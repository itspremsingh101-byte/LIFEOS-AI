import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, CheckCircle2, ArrowRight, Brain } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Button, Card, Badge } from '../components/ui/Primitives.jsx';

export default function OnboardingPage() {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState('narrative'); // 'narrative' | 'confirm'
  const [narrative, setNarrative] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState(null);

  const detectedTimezone =
    user?.timezone ||
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC');

  const handleExtract = async (e) => {
    e.preventDefault();
    if (narrative.trim().length < 10) {
      addToast('Please write a sentence or two about your goals and schedule.', 'warning');
      return;
    }
    setExtracting(true);
    try {
      const res = await api.post('/auth/onboarding/extract', {
        narrative,
        timezone: detectedTimezone,
      });
      setProfile(res.data.data);
      setStep('confirm');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await api.post('/auth/onboarding/confirm', {
        preferredName: profile.preferredName || user?.name || 'User',
        professionOrEducation: profile.professionOrEducation || '',
        primaryGoals: profile.primaryGoals || [],
        secondaryGoals: profile.secondaryGoals || [],
        interests: profile.interests || [],
        skills: profile.skills || [],
        dailyAvailableMinutes: Number(profile.dailyAvailableMinutes) || 90,
        studyOrWorkHours: profile.studyOrWorkHours || '',
        learningStyle: profile.learningStyle || '',
        existingHabits: profile.existingHabits || [],
        limitations: profile.limitations || [],
        timezone: profile.timezone || detectedTimezone,
      });
      await refreshUser();
      addToast('Profile and starter memories saved to PostgreSQL!', 'success');
      navigate('/dashboard');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateCsvField = (field, raw) => {
    setProfile((prev) => ({
      ...prev,
      [field]: raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    }));
  };

  return (
    <div className="min-h-screen bg-[#06080f] text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-2xl w-full space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Initialize Your LIFEOS Memory</h1>
              <p className="text-xs text-slate-400">
                Explain yourself naturally — LIFEOS extracts structured facts for your approval.
              </p>
            </div>
          </div>
          <Badge tone="violet">{step === 'narrative' ? 'Step 1 of 2' : 'Step 2 of 2'}</Badge>
        </div>

        {step === 'narrative' ? (
          <Card className="p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <h2 className="text-base font-semibold text-white">
                Tell LIFEOS about your current journey, goals, and constraints
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Include your profession or education, what you want to achieve, your current skills, daily available hours, preferred learning style, and any schedule limitations.
              </p>
            </div>

            <form onSubmit={handleExtract} className="space-y-4">
              <textarea
                rows={6}
                required
                value={narrative}
                onChange={(e) => setNarrative(e.target.value)}
                placeholder="Example: I'm Aarav, a CS college student. I know basic JavaScript and HTML. I want to become a full-stack developer in 90 days and practice DSA. I have 90 minutes each evening between 7 PM and 9 PM, prefer hands-on projects, and have college classes from 9 AM to 4 PM on weekdays."
                className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 p-4 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Nothing is saved until you review and confirm on the next step.
                </span>
                <Button type="submit" disabled={extracting}>
                  {extracting ? 'Extracting Profile...' : 'Extract Structured Profile'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <Card className="p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-violet-400" />
                <h2 className="text-base font-semibold text-white">
                  Review & Confirm Extracted Profile
                </h2>
              </div>
              <Badge tone={profile?.extractionMode === 'gemini_ai' ? 'emerald' : 'amber'}>
                {profile?.extractionMode === 'gemini_ai' ? 'AI Extracted' : 'Smart Parser'}
              </Badge>
            </div>

            <form onSubmit={handleConfirm} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Preferred Name</label>
                  <input
                    type="text"
                    required
                    value={profile?.preferredName || ''}
                    onChange={(e) => setProfile({ ...profile, preferredName: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Education / Profession</label>
                  <input
                    type="text"
                    value={profile?.professionOrEducation || ''}
                    onChange={(e) =>
                      setProfile({ ...profile, professionOrEducation: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Daily Available Time (minutes)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={720}
                    value={profile?.dailyAvailableMinutes || 90}
                    onChange={(e) =>
                      setProfile({ ...profile, dailyAvailableMinutes: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Study / Work Hours</label>
                  <input
                    type="text"
                    value={profile?.studyOrWorkHours || ''}
                    onChange={(e) => setProfile({ ...profile, studyOrWorkHours: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Primary Goals (comma-separated)
                </label>
                <input
                  type="text"
                  value={(profile?.primaryGoals || []).join(', ')}
                  onChange={(e) => updateCsvField('primaryGoals', e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Current Skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(profile?.skills || []).join(', ')}
                    onChange={(e) => updateCsvField('skills', e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Limitations / Constraints (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(profile?.limitations || []).join(', ')}
                    onChange={(e) => updateCsvField('limitations', e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Learning Style</label>
                  <input
                    type="text"
                    value={profile?.learningStyle || ''}
                    onChange={(e) => setProfile({ ...profile, learningStyle: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Existing Habits (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(profile?.existingHabits || []).join(', ')}
                    onChange={(e) => updateCsvField('existingHabits', e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Interests (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(profile?.interests || []).join(', ')}
                    onChange={(e) => updateCsvField('interests', e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Secondary Goals (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(profile?.secondaryGoals || []).join(', ')}
                    onChange={(e) => updateCsvField('secondaryGoals', e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <Button type="button" variant="ghost" onClick={() => setStep('narrative')}>
                  Edit Narrative
                </Button>
                <Button type="submit" disabled={saving}>
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Saving to PostgreSQL...' : 'Confirm & Launch LIFEOS'}
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
