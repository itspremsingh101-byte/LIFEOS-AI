import React, { useState } from 'react';
import { Settings, ShieldCheck, Play, Save } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge } from '../components/ui/Primitives.jsx';

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [preferredName, setPreferredName] = useState(user?.profile?.preferredName || '');
  const [profession, setProfession] = useState(user?.profile?.professionOrEducation || '');
  const [dailyMinutes, setDailyMinutes] = useState(user?.profile?.dailyAvailableMinutes || 90);
  const [studyHours, setStudyHours] = useState(user?.profile?.studyOrWorkHours || '');
  const [learningStyle, setLearningStyle] = useState(user?.profile?.learningStyle || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');
  const [prefs, setPrefs] = useState({
    dailyPlan: user?.preferences?.notifications?.dailyPlan ?? true,
    reminders: user?.preferences?.notifications?.reminders ?? true,
    missedTaskAlerts: user?.preferences?.notifications?.missedTaskAlerts ?? true,
    weeklyReport: user?.preferences?.notifications?.weeklyReport ?? true,
    adaptiveRescheduling: user?.preferences?.adaptiveRescheduling ?? true,
  });

  const [saving, setSaving] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/auth/settings', {
        name,
        timezone,
        profile: {
          preferredName,
          professionOrEducation: profession,
          dailyAvailableMinutes: Number(dailyMinutes),
          studyOrWorkHours: studyHours,
          learningStyle,
        },
        preferences: {
          adaptiveRescheduling: prefs.adaptiveRescheduling,
          notifications: {
            dailyPlan: prefs.dailyPlan,
            reminders: prefs.reminders,
            missedTaskAlerts: prefs.missedTaskAlerts,
            weeklyReport: prefs.weeklyReport,
          },
        },
      });
      await refreshUser();
      addToast('Settings and privacy preferences saved.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunAutomation = async () => {
    setRunningAuto(true);
    try {
      const res = await api.post('/automation/self');
      const { daily, weekly } = res.data.data || {};
      if (daily?.skipped && weekly?.skipped) {
        addToast('Daily & weekly automation checks are already up-to-date for this period.', 'info');
      } else {
        addToast('Daily & weekly automation check executed for your account.', 'success');
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setRunningAuto(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="h-6 w-6 text-violet-400" /> Settings &amp; Privacy
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure your daily capacity, timezone, autonomous notifications, and privacy controls.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Profile &amp; Bandwidth</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Preferred Name</label>
              <input
                type="text"
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Profession / Education</label>
              <input
                type="text"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Timezone</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Daily Available Minutes
              </label>
              <input
                type="number"
                min={15}
                max={720}
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Study / Work Hours</label>
              <input
                type="text"
                value={studyHours}
                onChange={(e) => setStudyHours(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Preferred Learning Style</label>
            <input
              type="text"
              value={learningStyle}
              onChange={(e) => setLearningStyle(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            Autonomous Notifications &amp; Adaptation
          </h2>
          <div className="space-y-3">
            {[
              { key: 'dailyPlan', label: 'Daily AI plan notifications' },
              { key: 'reminders', label: 'Upcoming task reminders' },
              { key: 'missedTaskAlerts', label: 'Missed task alerts' },
              { key: 'weeklyReport', label: 'Weekly evolution progress report' },
              { key: 'adaptiveRescheduling', label: 'Automatic weekly plan adaptation when overloaded' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between text-sm text-slate-300 cursor-pointer">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                  className="h-4 w-4 accent-violet-500 rounded"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <Button type="button" variant="secondary" size="sm" onClick={handleRunAutomation} disabled={runningAuto}>
              <Play className="h-3.5 w-3.5" />
              {runningAuto ? 'Running...' : 'Run Automation Check Now'}
            </Button>
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </Card>
      </form>

      <Card className="p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Security &amp; Data Isolation</h2>
          </div>
          <Badge tone="emerald">JWT + Ownership Enforced</Badge>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          All goals, tasks, plans, memories, and execution traces are isolated to your authenticated PostgreSQL user ID with Row Level Security. Sensitive or irreversible actions always require explicit human approval, and AI API keys never leave the backend server.
        </p>
      </Card>
    </div>
  );
}
