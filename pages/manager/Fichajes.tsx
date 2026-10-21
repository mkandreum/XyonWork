import React, { useCallback } from 'react';
import { managerService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { TeamFichajesView } from '../../components/TeamFichajesView';

export const ManagerFichajes: React.FC = () => {
    const { user } = useAuth() as any;
    const loadReportUsers = useCallback(async () => {
        const members = await managerService.getTeamMembers();
        return members.map(m => ({ id: m.id, name: m.name }));
    }, []);
    // A manager cannot edit their own punches (an admin does it), so they are not in this list
    const loadManualUsers = useCallback(async () => {
        const members = await managerService.getTeamMembers();
        return members.filter(m => m.id !== user?.id).map(m => ({ id: m.id, name: m.name }));
    }, [user?.id]);

    return (
        <div className="space-y-6">
            <div className="animate-slide-up">
                <h1 className="page-title">Fichajes del equipo</h1>
                <p className="page-subtitle">{user?.department}. Pulsa un día para ver, corregir o añadir fichajes.</p>
            </div>
            {user?.department && (
                <TeamFichajesView
                    department={user.department}
                    departments={[user.department]}
                    isAdmin={false}
                    loadManualUsers={loadManualUsers}
                    loadReportUsers={loadReportUsers}
                />
            )}
        </div>
    );
};
