import React, { useState } from 'react';
import { TeamCalendar } from './TeamCalendar';
import { CalendarPage as UserCalendar } from '../Calendar';

const ManagerCalendarPage: React.FC = () => {
	const [view, setView] = useState<'personal' | 'team'>('personal');

	return (
		<div className="space-y-6">
			<div className="flex gap-2 mb-4">
				<button
					aria-pressed={view === 'personal'}
					className={`btn ${view === 'personal' ? 'bg-ink text-paper dark:bg-paper dark:text-ink' : 'btn-secondary'}`}
					onClick={() => setView('personal')}
				>
					Mi calendario/cuadrante
				</button>
				<button
					aria-pressed={view === 'team'}
					className={`btn ${view === 'team' ? 'bg-ink text-paper dark:bg-paper dark:text-ink' : 'btn-secondary'}`}
					onClick={() => setView('team')}
				>
					Calendario de equipo
				</button>
			</div>
			{view === 'personal' && <UserCalendar />}
			{view === 'team' && <TeamCalendar />}
		</div>
	);
};

export default ManagerCalendarPage;
