import { clone, delay, fail, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables, type StoredAttendance, type StoredEmployee } from './data/store';
export type EmploymentStatus = 'active' | 'inactive' | 'terminated';
export type AttendanceStatus = 'present' | 'absent' | 'paid_leave' | 'unpaid_leave' | 'holiday';
export type PayType = 'monthly' | 'daily';
export type PayrollStatus = 'draft' | 'finalized' | 'paid';

export interface HrmSettings {
    id: string;
    timezone: string;
    currencyCode: string;
    workDays: number[];
    workStartTime: string;
    workEndTime: string;
    graceMinutes: number;
    isConfigured: boolean;
}

export interface OrganizationUnit {
    id: string;
    name: string;
    description?: string;
    departmentId?: string;
    isActive: boolean;
}

export interface Employee {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    joiningDate: string;
    terminationDate?: string;
    terminationReason?: string;
    status: EmploymentStatus;
    departmentId?: string;
    designationId?: string;
    department?: OrganizationUnit;
    designation?: OrganizationUnit;
    linkedUserId?: string;
    workDaysOverride?: number[];
    workStartTimeOverride?: string;
    workEndTimeOverride?: string;
    graceMinutesOverride?: number;
    notes?: string;
}

export interface AttendanceRecord {
    id: string;
    employeeId: string;
    employee: Employee;
    workDate: string;
    status: AttendanceStatus;
    source: 'self' | 'manual';
    checkInAt?: string;
    checkOutAt?: string;
    workedMinutes: number;
    lateMinutes: number;
    notes?: string;
}

export interface Holiday {
    id: string;
    holidayDate: string;
    name: string;
    isPaid: boolean;
}

export interface Compensation {
    id: string;
    employeeId: string;
    payType: PayType;
    baseRate: number;
    currencyCode: string;
    effectiveFrom: string;
    effectiveTo?: string;
    notes?: string;
}

export interface PayrollAdjustment {
    label: string;
    type: 'earning' | 'deduction';
    amount: number;
}

export interface PayrollItem {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    payType: PayType;
    baseRate: number;
    baseEarnings: number;
    adjustments: PayrollAdjustment[];
    additionsTotal: number;
    deductionsTotal: number;
    netPay: number;
    presentDays: number;
    absentDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    paidHolidayDays: number;
    unresolvedDays: number;
    workedMinutes: number;
    lateMinutes: number;
}

export interface PayrollRun {
    id: string;
    year: number;
    month: number;
    periodStart: string;
    periodEnd: string;
    currencyCode: string;
    status: PayrollStatus;
    totalNetPay: number;
    paidAt?: string;
    paymentReference?: string;
    items?: PayrollItem[];
}

export interface HrmOverview {
    activeEmployees: number;
    todayAttendance: number;
    today: string;
    currentDraftPayroll?: PayrollRun;
}

const downloadCsv = (rows: Array<Array<string | number | undefined>>, filename: string) => {
    const escape = (value: string | number | undefined) => {
        const text = value === undefined || value === null ? '' : String(value);
        return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const blob = new Blob([rows.map((row) => row.map(escape).join(',')).join('\n')], {
        type: 'text/csv;charset=utf-8',
    });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(href);
};

const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function withUnits(data: DataTables, employee: StoredEmployee): Employee {
    return {
        ...employee,
        department: data.hrm.departments.find((unit) => unit.id === employee.departmentId),
        designation: data.hrm.designations.find((unit) => unit.id === employee.designationId),
    };
}

function withEmployee(data: DataTables, record: StoredAttendance): AttendanceRecord {
    const employee = data.hrm.employees.find((item) => item.id === record.employeeId);
    return {
        ...record,
        employee: employee ? withUnits(data, employee) : ({ id: record.employeeId, firstName: 'Former', lastName: 'employee' } as Employee),
    };
}

function findEmployee(data: DataTables, id: string) {
    const employee = data.hrm.employees.find((item) => item.id === id);
    if (!employee) fail(404, 'Employee not found');
    return employee;
}

function myEmployee(data: DataTables) {
    const employee = data.hrm.employees.find((item) => item.linkedUserId === data.user.id);
    if (!employee) fail(404, 'No employee profile is linked to your account');
    return employee;
}

/** Late and worked minutes from the organization's schedule. */
function timing(data: DataTables, employee: StoredEmployee, checkInAt?: string, checkOutAt?: string) {
    const settings = data.hrm.settings;
    const start = employee.workStartTimeOverride || settings.workStartTime;
    const grace = employee.graceMinutesOverride ?? settings.graceMinutes;
    let lateMinutes = 0;
    if (checkInAt) {
        const checkIn = new Date(checkInAt);
        const [hour, minute] = start.split(':').map(Number);
        const scheduled = new Date(checkIn);
        scheduled.setHours(hour, minute, 0, 0);
        const late = Math.round((checkIn.getTime() - scheduled.getTime()) / 60000);
        lateMinutes = late > grace ? late : 0;
    }
    const workedMinutes = checkInAt && checkOutAt ? Math.max(0, Math.round((Date.parse(checkOutAt) - Date.parse(checkInAt)) / 60000)) : 0;
    return { lateMinutes, workedMinutes };
}

function attendanceRows(data: DataTables, params: Record<string, unknown>, onlyEmployeeId?: string) {
    const startDate = params.startDate as string | undefined;
    const endDate = params.endDate as string | undefined;
    return data.hrm.attendance.filter((record) => (!onlyEmployeeId || record.employeeId === onlyEmployeeId) && (!params.employeeId || record.employeeId === params.employeeId) && (!params.status || record.status === params.status) && (!startDate || record.workDate >= startDate) && (!endDate || record.workDate <= endDate)).sort((left, right) => right.workDate.localeCompare(left.workDate) || left.employeeId.localeCompare(right.employeeId));
}

function currentCompensation(data: DataTables, employeeId: string, onDate: string) {
    return data.hrm.compensations.filter((item) => item.employeeId === employeeId && item.effectiveFrom <= onDate && (!item.effectiveTo || item.effectiveTo >= onDate)).sort((left, right) => right.effectiveFrom.localeCompare(left.effectiveFrom))[0];
}

function totals(item: PayrollItem): PayrollItem {
    const additionsTotal = item.adjustments.filter((entry) => entry.type === 'earning').reduce((sum, entry) => sum + Number(entry.amount), 0);
    const deductionsTotal = item.adjustments.filter((entry) => entry.type === 'deduction').reduce((sum, entry) => sum + Number(entry.amount), 0);
    return {
        ...item,
        additionsTotal,
        deductionsTotal,
        netPay: Math.round((item.baseEarnings + additionsTotal - deductionsTotal) * 100) / 100,
    };
}

function buildPayroll(data: DataTables, year: number, month: number, id: string): PayrollRun {
    const periodStart = `${year}-${String(month).padStart(2, '0')}-01`;
    const periodEnd = localDate(new Date(year, month, 0));
    const holidays = new Set(data.hrm.holidays.filter((holiday) => holiday.isPaid).map((holiday) => holiday.holidayDate));
    const items = data.hrm.employees
        .filter((employee) => employee.status === 'active')
        .map((employee, index): PayrollItem => {
            const records = data.hrm.attendance.filter((record) => record.employeeId === employee.id && record.workDate >= periodStart && record.workDate <= periodEnd);
            const count = (status: string) => records.filter((record) => record.status === status).length;
            const compensation = currentCompensation(data, employee.id, periodEnd) || currentCompensation(data, employee.id, localDate());
            const payType = compensation?.payType || 'monthly';
            const baseRate = Number(compensation?.baseRate || 0);
            const presentDays = count('present');
            const absentDays = count('absent');
            const paidLeaveDays = count('paid_leave');
            const unpaidLeaveDays = count('unpaid_leave');
            const paidHolidayDays = count('holiday') || records.filter((record) => holidays.has(record.workDate)).length;
            // Working days in the period (up to today) with no attendance entry still need a decision.
            let unresolvedDays = 0;
            const workDays = employee.workDaysOverride || data.hrm.settings.workDays;
            const today = localDate();
            for (let day = new Date(`${periodStart}T00:00:00`); localDate(day) <= periodEnd && localDate(day) < today; day.setDate(day.getDate() + 1)) {
                const key = localDate(day);
                if (key < employee.joiningDate || !workDays.includes(day.getDay()) || holidays.has(key)) continue;
                if (!records.some((record) => record.workDate === key)) unresolvedDays += 1;
            }
            const dailyRate = payType === 'daily' ? baseRate : baseRate / 26;
            const baseEarnings = Math.round((payType === 'daily' ? dailyRate * (presentDays + paidLeaveDays + paidHolidayDays) : baseRate - dailyRate * (absentDays + unpaidLeaveDays)) * 100) / 100;
            return totals({
                id: `${id}_item_${index + 1}`,
                employeeId: employee.id,
                employeeCode: employee.employeeCode,
                employeeName: `${employee.firstName} ${employee.lastName}`,
                payType,
                baseRate,
                baseEarnings,
                adjustments: [],
                additionsTotal: 0,
                deductionsTotal: 0,
                netPay: 0,
                presentDays,
                absentDays,
                paidLeaveDays,
                unpaidLeaveDays,
                paidHolidayDays,
                unresolvedDays,
                workedMinutes: records.reduce((sum, record) => sum + record.workedMinutes, 0),
                lateMinutes: records.reduce((sum, record) => sum + record.lateMinutes, 0),
            });
        });
    return {
        id,
        year,
        month,
        periodStart,
        periodEnd,
        currencyCode: data.hrm.settings.currencyCode,
        status: 'draft',
        totalNetPay: Math.round(items.reduce((sum, item) => sum + item.netPay, 0) * 100) / 100,
        items,
    };
}

function findRun(data: DataTables, id: string) {
    const run = data.hrm.payrollRuns.find((item) => item.id === id);
    if (!run) fail(404, 'Payroll run not found');
    return run;
}

function changeRun(id: string, change: (run: PayrollRun) => void): Promise<PayrollRun> {
    return delay().then(() =>
        update((db) => {
            const run = findRun(db, id);
            change(run);
            return clone(run);
        })
    );
}

export const hrmService = {
    getOverview: async (): Promise<HrmOverview> => {
        await delay();
        const data = tables();
        const today = localDate();
        const draft = [...data.hrm.payrollRuns].filter((run) => run.status === 'draft').sort((left, right) => right.year * 12 + right.month - (left.year * 12 + left.month))[0];
        return {
            activeEmployees: data.hrm.employees.filter((employee) => employee.status === 'active').length,
            todayAttendance: data.hrm.attendance.filter((record) => record.workDate === today && record.status === 'present').length,
            today,
            currentDraftPayroll: draft ? clone({ ...draft, items: undefined }) : undefined,
        };
    },
    getSettings: async (): Promise<HrmSettings> => {
        await delay();
        return clone(tables().hrm.settings);
    },
    updateSettings: async (data: Omit<HrmSettings, 'id' | 'isConfigured'>): Promise<HrmSettings> => {
        await delay();
        return update((db) => {
            Object.assign(db.hrm.settings, data, { isConfigured: true });
            return clone(db.hrm.settings);
        });
    },

    getDepartments: async (): Promise<OrganizationUnit[]> => {
        await delay();
        return clone(tables().hrm.departments);
    },
    createDepartment: async (data: { name: string; description?: string }) => {
        await delay();
        if (!data.name?.trim()) fail(400, 'Department name is required');
        return update((db) => {
            const unit: OrganizationUnit = {
                id: newId('dep'),
                name: data.name.trim(),
                description: data.description,
                isActive: true,
            };
            db.hrm.departments.push(unit);
            return clone(unit);
        });
    },
    getDesignations: async (): Promise<OrganizationUnit[]> => {
        await delay();
        return clone(tables().hrm.designations);
    },
    createDesignation: async (data: { name: string; departmentId?: string; description?: string }) => {
        await delay();
        if (!data.name?.trim()) fail(400, 'Designation name is required');
        return update((db) => {
            const unit: OrganizationUnit = {
                id: newId('des'),
                name: data.name.trim(),
                departmentId: data.departmentId,
                description: data.description,
                isActive: true,
            };
            db.hrm.designations.push(unit);
            return clone(unit);
        });
    },

    getEmployees: async (params: Record<string, unknown> = {}): Promise<{ employees: Employee[]; total: number; page: number; totalPages: number }> => {
        await delay();
        const data = tables();
        const rows = data.hrm.employees.filter((employee) => matchesText(params.search as string, employee.firstName, employee.lastName, employee.employeeCode, employee.email, employee.phone) && (!params.status || employee.status === params.status) && (!params.departmentId || employee.departmentId === params.departmentId)).sort((left, right) => left.employeeCode.localeCompare(right.employeeCode));
        const page = paginate(rows, params.page as number, params.limit as number, 20);
        return {
            employees: clone(page.rows.map((employee) => withUnits(data, employee))),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    },
    getEmployee: async (id: string): Promise<Employee> => {
        await delay();
        const data = tables();
        return clone(withUnits(data, findEmployee(data, id)));
    },
    createEmployee: async (data: Partial<Employee>): Promise<Employee> => {
        await delay();
        if (!data.firstName || !data.lastName) fail(400, 'First and last name are required');
        return update((db) => {
            const highest = db.hrm.employees.reduce((max, employee) => Math.max(max, Number(employee.employeeCode.replace(/\D/g, '')) || 0), 0);
            const employee: StoredEmployee = {
                id: newId('emp'),
                employeeCode: `E-${String(highest + 1).padStart(3, '0')}`,
                firstName: data.firstName!,
                lastName: data.lastName!,
                email: data.email || undefined,
                phone: data.phone || undefined,
                joiningDate: data.joiningDate || localDate(),
                status: 'active',
                departmentId: data.departmentId,
                designationId: data.designationId,
                notes: data.notes,
            };
            db.hrm.employees.push(employee);
            return clone(withUnits(db, employee));
        });
    },
    updateEmployee: async (id: string, data: Partial<Employee>): Promise<Employee> => {
        await delay();
        return update((db) => {
            const employee = findEmployee(db, id);
            const { department: _department, designation: _designation, ...changes } = data;
            Object.assign(employee, changes);
            return clone(withUnits(db, employee));
        });
    },
    archiveEmployee: async (id: string): Promise<Employee> => {
        await delay();
        return update((db) => {
            const employee = findEmployee(db, id);
            employee.status = 'inactive';
            employee.terminationDate = localDate();
            return clone(withUnits(db, employee));
        });
    },
    linkEmployee: async (id: string, userId: string | null): Promise<Employee> => {
        await delay();
        return update((db) => {
            const employee = findEmployee(db, id);
            employee.linkedUserId = userId || undefined;
            return clone(withUnits(db, employee));
        });
    },
    getAccountCandidates: async (): Promise<Array<{ id: string; firstName: string; lastName: string; email: string }>> => {
        await delay();
        const data = tables();
        const linked = new Set(data.hrm.employees.map((employee) => employee.linkedUserId).filter(Boolean));
        return data.team.filter((user) => user.role === 'staff' && !linked.has(user.id)).map(({ id, firstName, lastName, email }) => ({ id, firstName, lastName, email }));
    },

    getAttendance: async (params: Record<string, unknown> = {}): Promise<{ records: AttendanceRecord[]; total: number }> => {
        await delay();
        const data = tables();
        const rows = attendanceRows(data, params);
        const page = paginate(rows, params.page as number, params.limit as number, 100);
        return {
            records: clone(page.rows.map((record) => withEmployee(data, record))),
            total: page.total,
        };
    },
    upsertAttendance: async (data: Record<string, unknown>): Promise<AttendanceRecord> => {
        await delay();
        if (!data.employeeId || !data.workDate) fail(400, 'Choose an employee and a date');
        return update((db) => {
            const employee = findEmployee(db, String(data.employeeId));
            const status = (data.status as AttendanceStatus) || 'present';
            const checkInAt = status === 'present' ? (data.checkInAt as string | undefined) : undefined;
            const checkOutAt = status === 'present' ? (data.checkOutAt as string | undefined) : undefined;
            const existing = db.hrm.attendance.find((record) => record.employeeId === employee.id && record.workDate === data.workDate);
            const values = {
                status,
                source: 'manual' as const,
                checkInAt,
                checkOutAt,
                notes: (data.notes as string) || undefined,
                ...timing(db, employee, checkInAt, checkOutAt),
            };
            const record: StoredAttendance = existing ? Object.assign(existing, values) : { id: newId('att'), employeeId: employee.id, workDate: String(data.workDate), ...values };
            if (!existing) db.hrm.attendance.push(record);
            return clone(withEmployee(db, record));
        });
    },
    recordLeave: async (data: Record<string, unknown>) => {
        await delay();
        return update((db) => {
            const employee = findEmployee(db, String(data.employeeId));
            const start = new Date(`${String(data.startDate || data.workDate)}T00:00:00`);
            const end = new Date(`${String(data.endDate || data.startDate || data.workDate)}T00:00:00`);
            const status = (data.status as AttendanceStatus) || (data.isPaid === false ? 'unpaid_leave' : 'paid_leave');
            const created: StoredAttendance[] = [];
            for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
                const workDate = localDate(day);
                const existing = db.hrm.attendance.find((record) => record.employeeId === employee.id && record.workDate === workDate);
                const values = {
                    status,
                    source: 'manual' as const,
                    workedMinutes: 0,
                    lateMinutes: 0,
                    checkInAt: undefined,
                    checkOutAt: undefined,
                    notes: (data.notes as string) || 'Leave',
                };
                if (existing) created.push(Object.assign(existing, values));
                else {
                    const record = { id: newId('att'), employeeId: employee.id, workDate, ...values };
                    db.hrm.attendance.push(record);
                    created.push(record);
                }
            }
            return clone(created.map((record) => withEmployee(db, record)));
        });
    },
    getMyEmployee: async (): Promise<Employee> => {
        await delay();
        const data = tables();
        return clone(withUnits(data, myEmployee(data)));
    },
    getMyAttendance: async (params: Record<string, unknown> = {}): Promise<{ records: AttendanceRecord[]; total: number }> => {
        await delay();
        const data = tables();
        const employee = myEmployee(data);
        const rows = attendanceRows(data, params, employee.id);
        const page = paginate(rows, params.page as number, params.limit as number, 100);
        return {
            records: clone(page.rows.map((record) => withEmployee(data, record))),
            total: page.total,
        };
    },
    clockIn: async (): Promise<AttendanceRecord> => {
        await delay();
        return update((db) => {
            const employee = myEmployee(db);
            const workDate = localDate();
            const existing = db.hrm.attendance.find((record) => record.employeeId === employee.id && record.workDate === workDate);
            if (existing?.checkInAt) fail(409, 'You have already clocked in today');
            const checkInAt = nowIso();
            const values = {
                status: 'present' as const,
                source: 'self' as const,
                checkInAt,
                checkOutAt: undefined,
                ...timing(db, employee, checkInAt),
            };
            const record = existing ? Object.assign(existing, values) : { id: newId('att'), employeeId: employee.id, workDate, ...values };
            if (!existing) db.hrm.attendance.push(record);
            return clone(withEmployee(db, record));
        });
    },
    clockOut: async (): Promise<AttendanceRecord> => {
        await delay();
        return update((db) => {
            const employee = myEmployee(db);
            const record = db.hrm.attendance.find((item) => item.employeeId === employee.id && item.checkInAt && !item.checkOutAt);
            if (!record) fail(409, 'You are not clocked in');
            record.checkOutAt = nowIso();
            Object.assign(record, timing(db, employee, record.checkInAt, record.checkOutAt));
            return clone(withEmployee(db, record));
        });
    },
    exportAttendance: (params: URLSearchParams) => {
        const data = tables();
        const rows = attendanceRows(data, Object.fromEntries(params.entries())).map((record) => withEmployee(data, record));
        downloadCsv([['Date', 'Employee code', 'Employee', 'Status', 'Check in', 'Check out', 'Worked minutes', 'Late minutes', 'Notes'], ...rows.map((record) => [record.workDate, record.employee.employeeCode, `${record.employee.firstName} ${record.employee.lastName}`, record.status, record.checkInAt ? new Date(record.checkInAt).toLocaleTimeString() : '', record.checkOutAt ? new Date(record.checkOutAt).toLocaleTimeString() : '', record.workedMinutes, record.lateMinutes, record.notes])], 'attendance.csv');
    },

    getHolidays: async (): Promise<Holiday[]> => {
        await delay();
        return clone([...tables().hrm.holidays].sort((left, right) => left.holidayDate.localeCompare(right.holidayDate)));
    },
    createHoliday: async (data: Omit<Holiday, 'id'>): Promise<Holiday> => {
        await delay();
        if (!data.name?.trim()) fail(400, 'Holiday name is required');
        return update((db) => {
            const holiday: Holiday = { id: newId('hol'), ...data };
            db.hrm.holidays.push(holiday);
            return clone(holiday);
        });
    },

    getCompensations: async (employeeId: string): Promise<Compensation[]> => {
        await delay();
        return clone(
            tables()
                .hrm.compensations.filter((item) => item.employeeId === employeeId)
                .sort((left, right) => right.effectiveFrom.localeCompare(left.effectiveFrom))
        );
    },
    createCompensation: async (employeeId: string, data: Omit<Compensation, 'id' | 'employeeId' | 'currencyCode'>): Promise<Compensation> => {
        await delay();
        if (!(Number(data.baseRate) > 0)) fail(400, 'Enter a base rate above zero');
        return update((db) => {
            findEmployee(db, employeeId);
            const previous = db.hrm.compensations.find((item) => item.employeeId === employeeId && !item.effectiveTo);
            if (previous && previous.effectiveFrom < data.effectiveFrom) {
                const end = new Date(`${data.effectiveFrom}T00:00:00`);
                end.setDate(end.getDate() - 1);
                previous.effectiveTo = localDate(end);
            }
            const compensation: Compensation = {
                id: newId('cmp'),
                employeeId,
                currencyCode: db.hrm.settings.currencyCode,
                ...data,
                baseRate: Number(data.baseRate),
            };
            db.hrm.compensations.push(compensation);
            return clone(compensation);
        });
    },

    getPayrollRuns: async (params: Record<string, unknown> = {}): Promise<{ runs: PayrollRun[]; total: number }> => {
        await delay();
        const runs = [...tables().hrm.payrollRuns].sort((left, right) => right.year * 12 + right.month - (left.year * 12 + left.month));
        const page = paginate(runs, params.page as number, params.limit as number, 100);
        return { runs: clone(page.rows.map((run) => ({ ...run, items: undefined }))), total: page.total };
    },
    getPayrollRun: async (id: string): Promise<PayrollRun> => {
        await delay();
        return clone(findRun(tables(), id));
    },
    generatePayroll: async (year: number, month: number): Promise<PayrollRun> => {
        await delay();
        return update((db) => {
            const existing = db.hrm.payrollRuns.find((run) => run.year === year && run.month === month);
            if (existing && existing.status !== 'draft') fail(409, 'Payroll for this month is already finalized');
            const run = buildPayroll(db, year, month, existing?.id || newId('pay'));
            if (existing) {
                // Keep manual adjustments when a draft is regenerated.
                run.items = run.items?.map((item) => {
                    const previous = existing.items?.find((entry) => entry.employeeId === item.employeeId);
                    return previous ? totals({ ...item, adjustments: previous.adjustments }) : item;
                });
                run.totalNetPay = Math.round((run.items || []).reduce((sum, item) => sum + item.netPay, 0) * 100) / 100;
                Object.assign(existing, run);
                return clone(existing);
            }
            db.hrm.payrollRuns.push(run);
            return clone(run);
        });
    },
    updatePayrollItem: async (runId: string, itemId: string, adjustments: PayrollAdjustment[]): Promise<PayrollItem> => {
        await delay();
        return update((db) => {
            const run = findRun(db, runId);
            if (run.status !== 'draft') fail(409, 'Reopen the payroll before changing it');
            const index = run.items?.findIndex((item) => item.id === itemId) ?? -1;
            if (!run.items || index < 0) fail(404, 'Payroll item not found');
            run.items[index] = totals({ ...run.items[index], adjustments });
            run.totalNetPay = Math.round(run.items.reduce((sum, item) => sum + item.netPay, 0) * 100) / 100;
            return clone(run.items[index]);
        });
    },
    finalizePayroll: (id: string): Promise<PayrollRun> =>
        changeRun(id, (run) => {
            if (run.items?.some((item) => item.unresolvedDays > 0)) fail(400, 'Record attendance for unresolved days before finalizing');
            run.status = 'finalized';
        }),
    reopenPayroll: (id: string): Promise<PayrollRun> =>
        changeRun(id, (run) => {
            if (run.status === 'paid') fail(409, 'Paid payroll cannot be reopened');
            run.status = 'draft';
        }),
    markPayrollPaid: (id: string, data: { paidAt?: string; paymentReference?: string; paymentNote?: string }): Promise<PayrollRun> =>
        changeRun(id, (run) => {
            if (run.status !== 'finalized') fail(409, 'Finalize the payroll first');
            run.status = 'paid';
            run.paidAt = data.paidAt || nowIso();
            run.paymentReference = data.paymentReference || `BANK-${Date.now().toString().slice(-6)}`;
        }),
    exportPayroll: (id: string) => {
        const run = findRun(tables(), id);
        downloadCsv([['Employee code', 'Employee', 'Pay type', 'Base rate', 'Base earnings', 'Additions', 'Deductions', 'Net pay', 'Present', 'Absent', 'Paid leave', 'Unpaid leave', 'Holidays'], ...(run.items || []).map((item) => [item.employeeCode, item.employeeName, item.payType, item.baseRate, item.baseEarnings, item.additionsTotal, item.deductionsTotal, item.netPay, item.presentDays, item.absentDays, item.paidLeaveDays, item.unpaidLeaveDays, item.paidHolidayDays])], `payroll-${run.year}-${String(run.month).padStart(2, '0')}.csv`);
    },
};
