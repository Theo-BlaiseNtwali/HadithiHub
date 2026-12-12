'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import {
  BookOpen, Film, FileDown, ShieldCheck, Lock, Sparkles,
  CheckCircle2, XCircle, PlusCircle, LogOut, User, Menu, X, ChevronLeft
} from 'lucide-react';

// ==========================================
// YOUR HUB SETTINGS (Edit anytime on GitHub)
// ==========================================
const HUB_CONFIG = {
  name: 'HadithiHub',
  mpesaNumber: '0757 843 679', // Replace with your M-Pesa Send Money number
  mpesaName: 'Titus', // Name that appears on M-Pesa confirmation
  adFreePriceKes: 200, // Monthly Ad-Free price
  pulpPriceKes: 500,   // Monthly Pulp + Print-at-Home PDF price
};

export default function HadithiHubApp() {
  // Navigation & UI state
  const [view, setView] = useState('home'); // 'home' | 'series' | 'reader' | 'weekly' | 'films' | 'pricing' | 'admin'
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [readerTheme, setReaderTheme] = useState('dark'); // 'dark' | 'sepia' | 'light'
  const [fontSize, setFontSize] = useState('text-lg');

  // User & Auth state
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMessage, setAuthMessage] = useState('');

  // Content state
  const [seriesList, setSeriesList] = useState([]);
  const [activeSeries, setActiveSeries] = useState(null);
  const [chaptersList, setChaptersList] = useState([]);
  const [activeChapter, setActiveChapter] = useState(null);
  const [weeklyIssues, setWeeklyIssues] = useState([]);
  const [loading, setLoading] = useState(true);

  // Payment submission state
  const [selectedPlan, setSelectedPlan] = useState('ad_free');
  const [mpesaCode, setMpesaCode] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [paymentStatusMsg, setPaymentStatusMsg] = useState('');
  const [myPayments, setMyPayments] = useState([]);

  // Admin state
  const [pendingPayments, setPendingPayments] = useState([]);
  const [newSeries, setNewSeries] = useState({ title: '', genre: 'Sci-Fi', synopsis: '', cover_url: '' });
  const [newChapter, setNewChapter] = useState({ series_id: '', chapter_number: 1, title: '', content: '', is_free_preview: true });
  const [newIssue, setNewIssue] = useState({ issue_number: 1, title: '', pdf_file: null });
  const [adminToast, setAdminToast] = useState('');

  useEffect(() => {
    initApp();
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) fetchProfile(currentUser.id);
      else setProfile(null);
    });
    return () => authListener.subscription.unsubscribe();
  }, []);

  async function initApp() {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      setUser(session.user);
      await fetchProfile(session.user.id);
    }
    await fetchPublicContent();
    setLoading(false);
  }

  async function fetchProfile(userId) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (data) {
      // Auto-downgrade if expired
      if (data.tier !== 'free' && data.expires_at && new Date(data.expires_at) < new Date()) {
        await supabase.from('profiles').update({ tier: 'free' }).eq('id', userId);
        data.tier = 'free';
      }
      setProfile(data);
      const { data: payments } = await supabase
        .from('payment_submissions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      setMyPayments(payments || []);

      if (data.is_admin) {
        fetchAdminPayments();
      }
    }
  }

  async function fetchPublicContent() {
    const { data: series } = await supabase.from('series').select('*').order('created_at', { ascending: false });
    const { data: issues } = await supabase.from('weekly_issues').select('*').order('issue_number', { ascending: false });
    setSeriesList(series || []);
    setWeeklyIssues(issues || []);
  }

  async function fetchAdminPayments() {
    const { data } = await supabase
      .from('payment_submissions')
      .select('*, profiles(email, display_name)')
      .order('created_at', { ascending: false });
    setPendingPayments(data || []);
  }

  // Auth Handlers
  async function handleAuth(e) {
    e.preventDefault();
    setAuthMessage('');
    if (authMode === 'signup') {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) setAuthMessage(error.message);
      else {
        setShowAuthModal(false);
        setEmail('');
        setPassword('');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthMessage(error.message);
      else {
        setShowAuthModal(false);
        setEmail('');
        setPassword('');
      }
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setView('home');
  }

  // Navigation Handlers
  async function openSeries(seriesItem) {
    setActiveSeries(seriesItem);
    const { data } = await supabase
      .from('chapters')
      .select('*')
      .eq('series_id', seriesItem.id)
      .order('chapter_number', { ascending: true });
    setChaptersList(data || []);
    setView('series');
  }

  function openChapter(chapter) {
    setActiveChapter(chapter);
    setView('reader');
    window.scrollTo(0, 0);
  }

  // Tier Access Helpers
  const activeTier = profile?.tier || 'free';
  const isPaidMember = activeTier === 'ad_free' || activeTier === 'pulp';
  const isPulpMember = activeTier === 'pulp';

  function canReadChapter(chapter) {
    if (!chapter) return false;
    if (profile?.is_admin) return true;
    if (chapter.is_free_preview) return true;
    return isPaidMember;
  }

  // Download Weekly PDF (Pulp Tier Only)
  async function handleDownloadPdf(issue) {
    if (!isPulpMember && !profile?.is_admin) {
      setView('pricing');
      return;
    }
    if (!issue.pdf_file_path) {
      alert('PDF file is being prepared for this issue.');
      return;
    }
    const { data, error } = await supabase.storage
      .from('weekly-pdfs')
      .createSignedUrl(issue.pdf_file_path, 300); // 5-minute secure download link
    if (error) {
      alert('Could not generate download link: ' + error.message);
    } else if (data?.signedUrl) {
      window.open(data.signedUrl, '_blank');
    }
  }

  // Submit Manual M-Pesa Payment
  async function handlePaymentSubmit(e) {
    e.preventDefault();
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    setPaymentStatusMsg('');
    const amount = selectedPlan === 'pulp' ? HUB_CONFIG.pulpPriceKes : HUB_CONFIG.adFreePriceKes;
    const { error } = await supabase.from('payment_submissions').insert({
      user_id: user.id,
      requested_tier: selectedPlan,
      duration_days: 30,
      mpesa_code: mpesaCode.trim().toUpperCase(),
      sender_phone: senderPhone.trim(),
      amount_kes: amount,
    });
    if (error) {
      setPaymentStatusMsg('Error: ' + (error.message.includes('unique') ? 'This M-Pesa code was already submitted.' : error.message));
    } else {
      setPaymentStatusMsg('Submitted! Your M-Pesa code is in the verification queue. Access activates once approved.');
      setMpesaCode('');
      fetchProfile(user.id);
    }
  }

  // Admin Actions
  async function handleApprovePayment(payment, approve) {
    if (!approve) {
      await supabase.from('payment_submissions').update({ status: 'rejected' }).eq('id', payment.id);
      setAdminToast('Payment rejected.');
      fetchAdminPayments();
      return;
    }
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + (payment.duration_days || 30));

    await supabase.from('payment_submissions').update({ status: 'approved' }).eq('id', payment.id);
    await supabase.from('profiles').update({
      tier: payment.requested_tier,
      expires_at: expiryDate.toISOString(),
    }).eq('id', payment.user_id);

    setAdminToast(`Approved ${payment.mpesa_code} — activated for 30 days!`);
    fetchAdminPayments();
  }

  async function handleCreateSeries(e) {
    e.preventDefault();
    const slug = newSeries.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString().slice(-4);
    const { error } = await supabase.from('series').insert({
      title: newSeries.title,
      slug,
      genre: newSeries.genre,
      synopsis: newSeries.synopsis,
      cover_url: newSeries.cover_url || null,
    });
    if (error) setAdminToast('Error: ' + error.message);
    else {
      setAdminToast('Series created!');
      setNewSeries({ title: '', genre: 'Sci-Fi', synopsis: '', cover_url: '' });
      fetchPublicContent();
    }
  }

  async function handleCreateChapter(e) {
    e.preventDefault();
    if (!newChapter.series_id) return setAdminToast('Select a series first.');
    const { error } = await supabase.from('chapters').insert({
      series_id: newChapter.series_id,
      chapter_number: Number(newChapter.chapter_number),
      title: newChapter.title,
      content: newChapter.content,
      is_free_preview: newChapter.is_free_preview,
    });
    if (error) setAdminToast('Error: ' + error.message);
    else {
      setAdminToast('Chapter published!');
      setNewChapter({ ...newChapter, chapter_number: Number(newChapter.chapter_number) + 1, title: '', content: '' });
    }
  }

  async function handleCreateWeeklyIssue(e) {
    e.preventDefault();
    let pdfPath = null;
    if (newIssue.pdf_file) {
      const fileName = `issue-${newIssue.issue_number}-${Date.now()}.pdf`;
      const { error: uploadErr } = await supabase.storage.from('weekly-pdfs').upload(fileName, newIssue.pdf_file);
      if (uploadErr) return setAdminToast('PDF Upload failed: ' + uploadErr.message);
      pdfPath = fileName;
    }
    const { error } = await supabase.from('weekly_issues').insert({
      issue_number: Number(newIssue.issue_number),
      title: newIssue.title,
      pdf_file_path: pdfPath,
    });
    if (error) setAdminToast('Error: ' + error.message);
    else {
      setAdminToast('Weekly Issue published!');
      setNewIssue({ issue_number: Number(newIssue.issue_number) + 1, title: '', pdf_file: null });
      fetchPublicContent();
    }
  }

  // Genre filtering
  const genres = ['All', ...new Set(seriesList.map((s) => s.genre))];
  const filteredSeries = selectedGenre === 'All' ? seriesList : seriesList.filter((s) => s.genre === selectedGenre);
  const latestIssue = weeklyIssues[0];

  const readerThemeClasses = {
    dark: 'bg-zinc-950 text-zinc-200',
    sepia: 'bg-[#f4ecd8] text-[#3b2f2f]',
    light: 'bg-white text-zinc-900',
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <button onClick={() => setView('home')} className="text-xl font-black tracking-tighter text-white flex items-center gap-2">
              <span className="bg-amber-500 text-black px-2 py-0.5 text-sm font-black uppercase">HH</span>
              <span>{HUB_CONFIG.name}</span>
            </button>
            <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-zinc-400">
              <button onClick={() => setView('home')} className={`hover:text-white ${view === 'home' ? 'text-white' : ''}`}>Stories</button>
              <button onClick={() => setView('weekly')} className={`hover:text-white ${view === 'weekly' ? 'text-white' : ''}`}>Weekly Issues</button>
              <button onClick={() => setView('films')} className={`hover:text-white flex items-center gap-1 ${view === 'films' ? 'text-white' : ''}`}>
                Films <span className="text-[10px] uppercase bg-zinc-800 text-amber-400 px-1.5 py-0.5 rounded">Soon</span>
              </button>
              <button onClick={() => setView('pricing')} className={`hover:text-amber-400 ${view === 'pricing' ? 'text-amber-400' : ''}`}>Membership</button>
              {profile?.is_admin && (
                <button onClick={() => setView('admin')} className="text-emerald-400 hover:text-emerald-300 font-semibold">
                  Admin Studio
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setView('pricing')}
                  className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-zinc-800 border border-zinc-700 text-amber-400"
                >
                  {activeTier === 'pulp' ? 'Pulp Edition' : activeTier === 'ad_free' ? 'Ad-Free' : 'Free Tier'}
                </button>
                <button onClick={handleLogout} title="Sign Out" className="text-zinc-400 hover:text-white p-1.5">
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setAuthMode('login'); setShowAuthModal(true); }}
                className="bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm px-4 py-1.5 rounded transition"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* MOBILE SUB-NAV */}
        <div className="flex md:hidden items-center justify-around border-t border-zinc-900 py-2 text-xs text-zinc-400">
          <button onClick={() => setView('home')} className={view === 'home' ? 'text-amber-400 font-bold' : ''}>Stories</button>
          <button onClick={() => setView('weekly')} className={view === 'weekly' ? 'text-amber-400 font-bold' : ''}>Weekly PDF</button>
          <button onClick={() => setView('films')} className={view === 'films' ? 'text-amber-400 font-bold' : ''}>Films</button>
          <button onClick={() => setView('pricing')} className={view === 'pricing' ? 'text-amber-400 font-bold' : ''}>Upgrade</button>
          {profile?.is_admin && (
            <button onClick={() => setView('admin')} className="text-emerald-400 font-bold">Admin</button>
          )}
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">
        {/* ==================== HOME VIEW ==================== */}
        {view === 'home' && (
          <div className="space-y-10">
            {/* Hero Weekly Anthology Banner */}
            <section className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-950 to-amber-950/20 p-6 md:p-10">
              <div className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Weekly Serialized Anthology</span>
                </div>
                <h1 className="text-3xl md:text-5xl font-black tracking-tight text-white">
                  {latestIssue ? `Issue #${latestIssue.issue_number}: ${latestIssue.title}` : 'New Chapters Every Week Across Every Genre.'}
                </h1>
                <p className="text-zinc-400 text-sm md:text-base leading-relaxed">
                  Read ongoing serialized fiction free with ads, go Ad-Free for full archive access, or unlock the Pulp Edition to download print-at-home weekly magazine PDFs.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  {latestIssue && (
                    <button
                      onClick={() => handleDownloadPdf(latestIssue)}
                      className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-5 py-2.5 rounded-lg text-sm flex items-center gap-2 transition"
                    >
                      <FileDown className="w-4 h-4" />
                      {isPulpMember ? 'Download Weekly Print PDF' : 'Get Print-at-Home PDF (Pulp Tier)'}
                    </button>
                  )}
                  <button
                    onClick={() => setView('pricing')}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white font-semibold px-5 py-2.5 rounded-lg text-sm transition"
                  >
                    Compare Tiers
                  </button>
                </div>
              </div>
            </section>

            {/* Genre Filter Pills */}
            <section className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <h2 className="text-xl font-bold tracking-tight">Ongoing Series</h2>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {genres.map((g) => (
                    <button
                      key={g}
                      onClick={() => setSelectedGenre(g)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                        selectedGenre === g ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <p className="text-zinc-500 text-sm">Loading stories...</p>
              ) : filteredSeries.length === 0 ? (
                <div className="border border-dashed border-zinc-800 rounded-xl p-10 text-center space-y-2">
                  <p className="text-zinc-400 font-medium">No stories published yet.</p>
                  <p className="text-zinc-600 text-sm">Log in as admin and open Admin Studio to publish your first series.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredSeries.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => openSeries(item)}
                      className="group cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900/50 hover:border-amber-500/60 overflow-hidden transition flex flex-col"
                    >
                      <div className="aspect-[16/9] bg-zinc-800 relative overflow-hidden">
                        {item.cover_url ? (
                          <img src={item.cover_url} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-tr from-zinc-900 to-zinc-800 text-zinc-600 font-black text-2xl tracking-widest uppercase">
                            {item.genre}
                          </div>
                        )}
                        <span className="absolute top-3 left-3 bg-black/80 backdrop-blur text-amber-400 text-[11px] font-bold uppercase px-2.5 py-0.5 rounded">
                          {item.genre}
                        </span>
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <h3 className="text-lg font-bold text-white group-hover:text-amber-400 transition">{item.title}</h3>
                          <p className="text-zinc-400 text-sm line-clamp-2 mt-1">{item.synopsis || 'New chapters added weekly.'}</p>
                        </div>
                        <div className="text-xs font-semibold text-zinc-500 flex items-center justify-between pt-2 border-t border-zinc-800/80">
                          <span className="uppercase">{item.status}</span>
                          <span className="text-amber-400">Read Chapters →</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== SERIES CHAPTER LIST VIEW ==================== */}
        {view === 'series' && activeSeries && (
          <div className="max-w-3xl mx-auto space-y-8">
            <button onClick={() => setView('home')} className="text-sm text-zinc-400 hover:text-white flex items-center gap-1">
              <ChevronLeft className="w-4 h-4" /> Back to Stories
            </button>

            <div className="space-y-3 border-b border-zinc-800 pb-6">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">{activeSeries.genre}</span>
              <h1 className="text-3xl md:text-4xl font-black text-white">{activeSeries.title}</h1>
              <p className="text-zinc-400 leading-relaxed">{activeSeries.synopsis}</p>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-bold">Chapters ({chaptersList.length})</h2>
              {chaptersList.length === 0 ? (
                <p className="text-zinc-500 text-sm">First chapter dropping soon.</p>
              ) : (
                chaptersList.map((ch) => {
                  const unlocked = canReadChapter(ch);
                  return (
                    <div
                      key={ch.id}
                      onClick={() => openChapter(ch)}
                      className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40 hover:border-zinc-600 cursor-pointer flex items-center justify-between transition"
                    >
                      <div>
                        <span className="text-xs font-bold text-zinc-500 uppercase">Chapter {ch.chapter_number}</span>
                        <h3 className="font-semibold text-white">{ch.title}</h3>
                      </div>
                      <div>
                        {unlocked ? (
                          <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-1 rounded">
                            {ch.is_free_preview && !isPaidMember ? 'Free Preview' : 'Read'}
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-amber-400 bg-amber-950/40 border border-amber-800/50 px-2.5 py-1 rounded flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Members Only
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== CHAPTER READER VIEW ==================== */}
        {view === 'reader' && activeChapter && (
          <div className={`max-w-3xl mx-auto rounded-2xl p-6 md:p-10 transition-colors ${readerThemeClasses[readerTheme]}`}>
            <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-current/10">
              <button onClick={() => setView('series')} className="text-sm opacity-75 hover:opacity-100 flex items-center gap-1">
                <ChevronLeft className="w-4 h-4" /> {activeSeries?.title}
              </button>

              {/* Reader Controls */}
              <div className="flex items-center gap-2 text-xs">
                <button onClick={() => setFontSize('text-base')} className="px-2 py-1 rounded border border-current/20">A-</button>
                <button onClick={() => setFontSize('text-lg')} className="px-2 py-1 rounded border border-current/20">A</button>
                <button onClick={() => setFontSize('text-xl')} className="px-2 py-1 rounded border border-current/20">A+</button>
                <span className="mx-1 opacity-30">|</span>
                <button onClick={() => setReaderTheme('dark')} className="w-5 h-5 rounded-full bg-zinc-900 border border-zinc-600" title="Dark" />
                <button onClick={() => setReaderTheme('sepia')} className="w-5 h-5 rounded-full bg-[#f4ecd8] border border-amber-700" title="Sepia" />
                <button onClick={() => setReaderTheme('light')} className="w-5 h-5 rounded-full bg-white border border-zinc-400" title="Light" />
              </div>
            </div>

            {canReadChapter(activeChapter) ? (
              <article className="space-y-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest opacity-60">Chapter {activeChapter.chapter_number}</p>
                  <h1 className="text-2xl md:text-3xl font-black mt-1">{activeChapter.title}</h1>
                </div>

                {/* Ad Slot for Free Tier Readers Only */}
                {!isPaidMember && !profile?.is_admin && (
                  <div className="p-4 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5 text-center text-xs space-y-1">
                    <p className="uppercase tracking-wider font-bold text-amber-500">Sponsor / Newsstand Ad Slot</p>
                    <p className="opacity-75">Reading on the Free Ad-Supported tier. Upgrade for KES {HUB_CONFIG.adFreePriceKes}/mo to remove interruptions and unlock all chapters.</p>
                  </div>
                )}

                <div className={`${fontSize} leading-relaxed whitespace-pre-line font-serif`}>
                  {activeChapter.content}
                </div>
              </article>
            ) : (
              <div className="py-16 text-center space-y-4">
                <Lock className="w-10 h-10 text-amber-500 mx-auto" />
                <h2 className="text-2xl font-black">This Chapter is for Members</h2>
                <p className="text-sm opacity-75 max-w-md mx-auto">
                  Support {HUB_CONFIG.name} via M-Pesa to unlock every chapter across all genres—or grab the Pulp Edition to download printable weekly PDF issues.
                </p>
                <button
                  onClick={() => setView('pricing')}
                  className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-6 py-2.5 rounded-lg text-sm"
                >
                  Unlock Access via M-Pesa
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== WEEKLY ISSUES & PRINT PDF VIEW ==================== */}
        {view === 'weekly' && (
          <div className="space-y-6">
            <div className="border-b border-zinc-800 pb-4">
              <h1 className="text-3xl font-black">Weekly Anthology Issues</h1>
              <p className="text-zinc-400 text-sm mt-1">
                Compiled weekly editions formatted for home printing and folding. Exclusive to <strong>Pulp Edition</strong> members.
              </p>
            </div>

            {weeklyIssues.length === 0 ? (
              <p className="text-zinc-500 text-sm">Issue #1 is currently in layout. Check back soon!</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {weeklyIssues.map((issue) => (
                  <div key={issue.id} className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/50 flex items-center justify-between gap-4">
                    <div>
                      <span className="text-xs font-bold uppercase text-amber-400">Issue #{issue.issue_number}</span>
                      <h3 className="text-xl font-bold mt-1">{issue.title}</h3>
                      <p className="text-xs text-zinc-500 mt-1">Released: {issue.release_date}</p>
                    </div>
                    <button
                      onClick={() => handleDownloadPdf(issue)}
                      className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 shrink-0 ${
                        isPulpMember || profile?.is_admin
                          ? 'bg-amber-500 hover:bg-amber-400 text-black'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {isPulpMember || profile?.is_admin ? <FileDown className="w-4 h-4" /> : <Lock className="w-4 h-4 text-amber-400" />}
                      {isPulpMember || profile?.is_admin ? 'Download PDF' : 'Pulp Tier Only'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== FILMS / STUDIO TEASER VIEW ==================== */}
        {view === 'films' && (
          <div className="max-w-3xl mx-auto py-12 text-center space-y-4 border border-zinc-800 rounded-2xl bg-zinc-900/30 p-8">
            <Film className="w-12 h-12 text-amber-500 mx-auto" />
            <span className="text-xs font-bold uppercase tracking-widest text-amber-400">Studio Roadmap</span>
            <h1 className="text-3xl md:text-4xl font-black">{HUB_CONFIG.name} Original Films</h1>
            <p className="text-zinc-400 text-sm md:text-base max-w-xl mx-auto leading-relaxed">
              Stories come first—original short films and feature productions are next. Active subscribers will get automatic streaming access right here as productions wrap.
            </p>
          </div>
        )}

        {/* ==================== PRICING & MANUAL M-PESA CHECKOUT ==================== */}
        {view === 'pricing' && (
          <div className="max-w-4xl mx-auto space-y-10">
            <div className="text-center space-y-2">
              <h1 className="text-3xl font-black">Choose Your Access Tier</h1>
              <p className="text-zinc-400 text-sm">30-day passes via M-Pesa. No automatic bank deductions.</p>
            </div>

            {/* 3 Tier Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-4">
                <h3 className="font-bold text-lg">Newsstand</h3>
                <p className="text-2xl font-black">KES 0 <span className="text-xs font-normal text-zinc-500">/ forever</span></p>
                <ul className="text-xs text-zinc-400 space-y-2">
                  <li>• Free preview chapters of every series</li>
                  <li>• Supported by non-intrusive ads</li>
                </ul>
              </div>

              <div
                onClick={() => setSelectedPlan('ad_free')}
                className={`p-6 rounded-xl border cursor-pointer transition space-y-4 ${
                  selectedPlan === 'ad_free' ? 'border-amber-500 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900/40'
                }`}
              >
                <h3 className="font-bold text-lg text-white">Ad-Free All-Access</h3>
                <p className="text-2xl font-black text-amber-400">KES {HUB_CONFIG.adFreePriceKes} <span className="text-xs font-normal text-zinc-400">/ 30 days</span></p>
                <ul className="text-xs text-zinc-300 space-y-2">
                  <li>• Zero ads or interruptions</li>
                  <li>• Full access to all chapters across every genre</li>
                </ul>
              </div>

              <div
                onClick={() => setSelectedPlan('pulp')}
                className={`p-6 rounded-xl border cursor-pointer transition space-y-4 ${
                  selectedPlan === 'pulp' ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-800 bg-zinc-900/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-lg text-white">Pulp Edition</h3>
                  <span className="text-[10px] font-black uppercase bg-amber-500 text-black px-2 py-0.5 rounded">Best</span>
                </div>
                <p className="text-2xl font-black text-amber-400">KES {HUB_CONFIG.pulpPriceKes} <span className="text-xs font-normal text-zinc-400">/ 30 days</span></p>
                <ul className="text-xs text-zinc-300 space-y-2">
                  <li>• Everything in Ad-Free All-Access</li>
                  <li>• <strong>Download weekly print-at-home PDF issues</strong></li>
                </ul>
              </div>
            </div>

            {/* M-Pesa Payment Form */}
            <div className="p-6 md:p-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl font-bold">Pay via M-Pesa Send Money</h2>
                <p className="text-sm text-zinc-400">
                  1. Go to M-Pesa → <strong>Send Money</strong> → Enter <strong className="text-white">{HUB_CONFIG.mpesaNumber}</strong> ({HUB_CONFIG.mpesaName}).
                </p>
                <p className="text-sm text-zinc-400">
                  2. Send <strong className="text-amber-400">KES {selectedPlan === 'pulp' ? HUB_CONFIG.pulpPriceKes : HUB_CONFIG.adFreePriceKes}</strong> for 30 days of <strong>{selectedPlan === 'pulp' ? 'Pulp Edition' : 'Ad-Free'}</strong>.
                </p>
                <p className="text-sm text-zinc-400">
                  3. Paste your M-Pesa confirmation code below for approval:
                </p>
              </div>

              <form onSubmit={handlePaymentSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  placeholder="M-Pesa Code (e.g. QKL89...)"
                  value={mpesaCode}
                  onChange={(e) => setMpesaCode(e.target.value)}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm uppercase"
                />
                <input
                  type="text"
                  required
                  placeholder="Your M-Pesa Phone (07...)"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm"
                />
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg px-5 py-2.5 text-sm transition">
                  {user ? 'Submit for Verification' : 'Sign In to Submit'}
                </button>
              </form>

              {paymentStatusMsg && <p className="text-sm text-amber-400 font-medium">{paymentStatusMsg}</p>}

              {myPayments.length > 0 && (
                <div className="pt-4 border-t border-zinc-800 space-y-2">
                  <p className="text-xs font-bold uppercase text-zinc-500">Your Payment History</p>
                  {myPayments.map((p) => (
                    <div key={p.id} className="text-xs flex items-center justify-between bg-zinc-950 p-3 rounded-lg">
                      <span>Code: <strong>{p.mpesa_code}</strong> • KES {p.amount_kes} ({p.requested_tier})</span>
                      <span className={`font-bold uppercase ${
                        p.status === 'approved' ? 'text-emerald-400' : p.status === 'rejected' ? 'text-red-400' : 'text-amber-400'
                      }`}>{p.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== PRIVATE ADMIN STUDIO ==================== */}
        {view === 'admin' && profile?.is_admin && (
          <div className="space-y-10">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <h1 className="text-2xl font-black text-emerald-400 flex items-center gap-2">
                <ShieldCheck className="w-6 h-6" /> Admin Studio
              </h1>
              {adminToast && <span className="text-xs bg-emerald-950 text-emerald-300 border border-emerald-700 px-3 py-1 rounded">{adminToast}</span>}
            </div>

            {/* 1. M-Pesa Verification Queue */}
            <section className="space-y-4">
              <h2 className="text-lg font-bold">M-Pesa Payment Verification Queue</h2>
              {pendingPayments.length === 0 ? (
                <p className="text-sm text-zinc-500">No payment submissions yet.</p>
              ) : (
                <div className="space-y-2">
                  {pendingPayments.map((p) => (
                    <div key={p.id} className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/50 flex flex-wrap items-center justify-between gap-4">
                      <div className="text-sm">
                        <p className="font-bold text-white">
                          Code: <span className="text-amber-400">{p.mpesa_code}</span> • KES {p.amount_kes} ({p.requested_tier})
                        </p>
                        <p className="text-xs text-zinc-400">
                          From: {p.sender_phone} • Reader: {p.profiles?.email} • Status: <strong className="uppercase">{p.status}</strong>
                        </p>
                      </div>
                      {p.status === 'pending' && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleApprovePayment(p, true)}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve (30d)
                          </button>
                          <button
                            onClick={() => handleApprovePayment(p, false)}
                            className="bg-red-900/60 hover:bg-red-800 text-red-200 text-xs font-bold px-3 py-1.5 rounded flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 2. Create New Series & Weekly Issue */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <form onSubmit={handleCreateSeries} className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-4">
                <h2 className="text-lg font-bold">Create New Story Series</h2>
                <input
                  type="text" required placeholder="Series Title"
                  value={newSeries.title} onChange={(e) => setNewSeries({ ...newSeries, title: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="text" required placeholder="Genre (e.g. Sci-Fi, Noir, Fantasy, Drama)"
                  value={newSeries.genre} onChange={(e) => setNewSeries({ ...newSeries, genre: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="text" placeholder="Cover Image URL (optional)"
                  value={newSeries.cover_url} onChange={(e) => setNewSeries({ ...newSeries, cover_url: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <textarea
                  rows="3" placeholder="Short synopsis..."
                  value={newSeries.synopsis} onChange={(e) => setNewSeries({ ...newSeries, synopsis: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <button type="submit" className="bg-amber-500 text-black font-bold text-sm px-4 py-2 rounded-lg">
                  Create Series
                </button>
              </form>

              <form onSubmit={handleCreateWeeklyIssue} className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-4">
                <h2 className="text-lg font-bold">Publish Weekly Print PDF Issue</h2>
                <input
                  type="number" required placeholder="Issue Number (e.g. 1)"
                  value={newIssue.issue_number} onChange={(e) => setNewIssue({ ...newIssue, issue_number: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="text" required placeholder="Issue Headline / Theme"
                  value={newIssue.title} onChange={(e) => setNewIssue({ ...newIssue, title: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <div className="space-y-1">
                  <label className="text-xs text-zinc-400">Upload Print-at-Home PDF (Pulp Edition):</label>
                  <input
                    type="file" accept="application/pdf"
                    onChange={(e) => setNewIssue({ ...newIssue, pdf_file: e.target.files?.[0] || null })}
                    className="w-full text-xs text-zinc-400"
                  />
                </div>
                <button type="submit" className="bg-amber-500 text-black font-bold text-sm px-4 py-2 rounded-lg">
                  Publish Weekly Issue
                </button>
              </form>
            </div>

            {/* 3. Publish New Chapter */}
            <form onSubmit={handleCreateChapter} className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-4">
              <h2 className="text-lg font-bold">Publish New Chapter</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <select
                  required
                  value={newChapter.series_id}
                  onChange={(e) => setNewChapter({ ...newChapter, series_id: e.target.value })}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">-- Select Series --</option>
                  {seriesList.map((s) => (
                    <option key={s.id} value={s.id}>{s.title}</option>
                  ))}
                </select>
                <input
                  type="number" required placeholder="Chapter #"
                  value={newChapter.chapter_number}
                  onChange={(e) => setNewChapter({ ...newChapter, chapter_number: e.target.value })}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="text" required placeholder="Chapter Title"
                  value={newChapter.title}
                  onChange={(e) => setNewChapter({ ...newChapter, title: e.target.value })}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={newChapter.is_free_preview}
                  onChange={(e) => setNewChapter({ ...newChapter, is_free_preview: e.target.checked })}
                />
                Free Preview Chapter (readable on Free tier with ads)
              </label>
              <textarea
                rows="10" required placeholder="Paste your story chapter text here..."
                value={newChapter.content}
                onChange={(e) => setNewChapter({ ...newChapter, content: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg p-4 text-sm font-serif"
              />
              <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm px-6 py-2.5 rounded-lg">
                Publish Chapter Now
              </button>
            </form>
          </div>
        )}
      </main>

      {/* AUTH MODAL */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-sm w-full p-6 space-y-5 relative">
            <button onClick={() => setShowAuthModal(false)} className="absolute top-4 right-4 text-zinc-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-black">{authMode === 'login' ? `Sign In to ${HUB_CONFIG.name}` : `Join ${HUB_CONFIG.name}`}</h2>
            <form onSubmit={handleAuth} className="space-y-4">
              <input
                type="email" required placeholder="Email address"
                value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3.5 py-2.5 text-sm"
              />
              <input
                type="password" required placeholder="Password (min 6 chars)"
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3.5 py-2.5 text-sm"
              />
              {authMessage && <p className="text-xs text-red-400">{authMessage}</p>}
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2.5 rounded-lg text-sm">
                {authMode === 'login' ? 'Sign In' : 'Create Free Account'}
              </button>
            </form>
            <p className="text-xs text-center text-zinc-400">
              {authMode === 'login' ? "Don't have an account? " : 'Already have an account? '}
              <button
                onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setAuthMessage(''); }}
                className="text-amber-400 font-bold underline"
              >
                {authMode === 'login' ? 'Sign Up' : 'Sign In'}
              </button>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
