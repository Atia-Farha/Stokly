import { clone, delay, fail } from './data/query';
import { tables } from './data/store';
import { User } from './types';

class TeamService {
    async getTeamMembers(): Promise<User[]> {
        await delay();
        return clone(tables().team) as User[];
    }

    async getTeamMember(userId: string): Promise<User> {
        await delay();
        const member = tables().team.find((user) => user.id === userId);
        if (!member) fail(404, 'Team member not found');
        return clone(member) as User;
    }
}

export const teamService = new TeamService();
