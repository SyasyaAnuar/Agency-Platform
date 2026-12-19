import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Send,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DIVISIONS } from '../../data/agents';
import { useAgency } from '../../context/AgencyContext';
import { DiscussionRoom, RoomMessage } from '../../types/agency';
import { fetchWorkspaceOverview, runRoomStep } from '../../utils/aiClient';
import { copyText, shareContent } from '../../utils/shareAndExport';
import { MarkdownBlock } from './MarkdownBlock';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const RoomsView: React.FC = () => {
  const {
    allAgents,
    user,
    workspaceToken,
    connectWorkspace,
    discussionRooms,
    roomMessagesByRoom,
    createDiscussionRoom,
    updateDiscussionRoom,
    deleteDiscussionRoom,
    loadRoomMessages,
    addRoomMessage,
    saveAgentRun,
    language,
    isOwnerSession,
    loggedInStaff,
    workspacesById,
  } = useAgency();

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [composerMode, setComposerMode] = useState<'all' | string>('all');
  const [input, setInput] = useState('');
  const [runningAgentName, setRunningAgentName] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [listening, setListening] = useState(false);

  // Room Create/Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<DiscussionRoom | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formContext, setFormContext] = useState('');
  const [formAgentIds, setFormAgentIds] = useState<string[]>([
    'product-strategist',
    'frontend-wizard',
    'delivery-risk-lead',
  ]);
  const [formUseWorkspace, setFormUseWorkspace] = useState(false);
  const [formInvitedStaffCodes, setFormInvitedStaffCodes] = useState<string[]>([]);
  const [savingRoom, setSavingRoom] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const supportsSpeech = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  const visibleRooms = useMemo(() => {
    if (isOwnerSession) return discussionRooms;
    const staffCode = (loggedInStaff?.staffCode || '').trim().toUpperCase();
    if (!staffCode) return [];
    return discussionRooms.filter((r) =>
      (r.invitedStaffCodes || []).some((c) => c.trim().toUpperCase() === staffCode)
    );
  }, [discussionRooms, isOwnerSession, loggedInStaff?.staffCode]);

  const invitableStaffOptions = useMemo(() => {
    const list: Array<{
      code: string;
      name: string;
      role: string;
      unitName: string;
      isManager: boolean;
    }> = [];
    const seen = new Set<string>();
    Object.values(workspacesById).forEach((ws) => {
      (ws.staff || []).forEach((st) => {
        if (st.employmentStatus === 'Resigned') return;
        const code = (st.staffCode || '').trim().toUpperCase();
        if (!code || seen.has(code)) return;
        seen.add(code);
        list.push({
          code,
          name: st.name,
          role: st.role,
          unitName: ws.businessName,
          isManager: Boolean(st.isManager || /pengurus|manager|supervisor|doktor|ketua/i.test(st.role)),
        });
      });
    });
    return list.sort((a, b) => Number(b.isManager) - Number(a.isManager) || a.name.localeCompare(b.name));
  }, [workspacesById]);

  useEffect(() => {
    if (!activeRoomId && visibleRooms.length > 0) {
      setActiveRoomId(visibleRooms[0].id);
    } else if (activeRoomId && !visibleRooms.some((r) => r.id === activeRoomId)) {
      setActiveRoomId(visibleRooms[0]?.id || null);
    }
  }, [activeRoomId, visibleRooms]);

  const activeRoom = useMemo(
    () => visibleRooms.find((r) => r.id === activeRoomId) || null,
    [activeRoomId, visibleRooms]
  );

  const activeMessages: RoomMessage[] = useMemo(
    () => (activeRoom ? roomMessagesByRoom[activeRoom.id] || [] : []),
    [activeRoom, roomMessagesByRoom]
  );

  const participatingAgents = useMemo(() => {
    if (!activeRoom) return [];
    return activeRoom.agentIds
      .map((id) => allAgents.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
  }, [activeRoom, allAgents]);

  useEffect(() => {
    if (!activeRoom || !user) return;
    let cancelled = false;
    setLoadingMessages(true);
    void loadRoomMessages(activeRoom.id)
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load room messages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRoom?.id, user?.uid, loadRoomMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeMessages.length, runningAgentName]);

  const filteredModalAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return allAgents;
    return allAgents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.division.toLowerCase().includes(q) ||
        a.tagline.toLowerCase().includes(q)
    );
  }, [agentSearch, allAgents]);

  const openCreateModal = () => {
    setEditingRoom(null);
    setFormTitle('');
    setFormContext('');
    setFormAgentIds(['product-strategist', 'frontend-wizard', 'delivery-risk-lead']);
    setFormUseWorkspace(Boolean(workspaceToken));
    setFormInvitedStaffCodes([]);
    setAgentSearch('');
    setModalOpen(true);
  };

  const openEditModal = (room: DiscussionRoom) => {
    setEditingRoom(room);
    setFormTitle(room.title);
    setFormContext(room.projectContext);
    setFormAgentIds(room.agentIds);
    setFormUseWorkspace(room.useWorkspaceContext);
    setFormInvitedStaffCodes(room.invitedStaffCodes || []);
    setAgentSearch('');
    setModalOpen(true);
  };

  const toggleFormStaffCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    setFormInvitedStaffCodes((prev) =>
      prev.includes(clean) ? prev.filter((c) => c !== clean) : prev.length >= 25 ? prev : [...prev, clean]
    );
  };

  const toggleFormAgent = (agentId: string) => {
    setFormAgentIds((prev) => {
      if (prev.includes(agentId)) {
        return prev.length > 1 ? prev.filter((id) => id !== agentId) : prev;
      }
      if (prev.length >= 6) return prev;
      return [...prev, agentId];
    });
  };

  const handleSaveRoomModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerSession || !formTitle.trim() || formAgentIds.length === 0 || savingRoom) return;
    setSavingRoom(true);
    setError(null);
    try {
      if (editingRoom) {
        await updateDiscussionRoom(editingRoom.id, {
          title: formTitle.trim(),
          projectContext: formContext.trim(),
          agentIds: formAgentIds,
          useWorkspaceContext: formUseWorkspace,
          invitedStaffCodes: formInvitedStaffCodes,
        });
      } else {
        const created = await createDiscussionRoom({
          title: formTitle.trim(),
          projectContext: formContext.trim(),
          agentIds: formAgentIds,
          useWorkspaceContext: formUseWorkspace,
          invitedStaffCodes: formInvitedStaffCodes,
        });
        setActiveRoomId(created.id);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save discussion room.');
    } finally {
      setSavingRoom(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    setError(null);
    try {
      await deleteDiscussionRoom(roomId);
      setConfirmDeleteRoomId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete room.');
    }
  };

  const toggleDictation = () => {
    if (!supportsSpeech) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !input.trim() || runningAgentName) return;

    const promptText = input.trim();
    setInput('');
    setError(null);

    const targets =
      composerMode === 'all'
        ? participatingAgents
        : participatingAgents.filter((a) => a.id === composerMode);

    if (targets.length === 0) {
      setError('Select at least one AI specialist in this room.');
      return;
    }

    try {
      let workspaceSummary = '';
      if (isOwnerSession && activeRoom.useWorkspaceContext && workspaceToken) {
        try {
          const ov = await fetchWorkspaceOverview(workspaceToken);
          workspaceSummary = [
            `Emails: ${ov.emails.slice(0, 4).map((m) => `${m.subject} (${m.from})`).join(' | ') || 'None'}`,
            `Calendar: ${ov.events.slice(0, 4).map((ev) => `${ev.summary} (${ev.start})`).join(' | ') || 'None'}`,
            `Tasks: ${ov.tasks.slice(0, 5).map((t) => t.title).join(' | ') || 'None'}`,
          ].join('\n');
        } catch {
          workspaceSummary = '';
        }
      }

      const senderName = loggedInStaff
        ? `${loggedInStaff.name} (${loggedInStaff.staffCode || 'Staf'})`
        : user?.displayName || (language === 'ms' ? 'Pemilik' : 'Owner');
      const senderId = loggedInStaff?.staffCode || loggedInStaff?.id || user?.uid || 'owner';

      const ownerMsg = await addRoomMessage(activeRoom.id, {
        senderType: 'user',
        senderId,
        senderName,
        content: promptText,
      });

      let rollingHistory = [...activeMessages, ownerMsg];

      for (const specialist of targets) {
        setRunningAgentName(specialist.name);
        const replyText = await runRoomStep({
          roomTitle: activeRoom.title,
          projectContext: activeRoom.projectContext,
          workspaceSummary,
          agentName: specialist.name,
          systemPrompt: specialist.systemPrompt,
          otherParticipants: participatingAgents
            .filter((p) => p.id !== specialist.id)
            .map((p) => p.name),
          threadHistory: rollingHistory.map((m) => ({
            senderName: m.senderName,
            senderType: m.senderType,
            content: m.content,
          })),
          userPrompt: promptText,
        });

        const agentMsg = await addRoomMessage(activeRoom.id, {
          senderType: 'agent',
          senderId: specialist.id,
          senderName: specialist.name,
          content: replyText || 'No response generated.',
        });
        rollingHistory = [...rollingHistory, agentMsg];
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run discussion turn.');
    } finally {
      setRunningAgentName(null);
    }
  };

  const handleSaveMessage = async (msg: RoomMessage) => {
    const matchedAgent = allAgents.find((a) => a.id === msg.senderId);
    await saveAgentRun({
      agentId: msg.senderId,
      agentName: msg.senderName,
      division: matchedAgent?.division || 'product',
      title: `${activeRoom?.title || 'Room'} · ${msg.senderName}`,
      prompt: activeRoom?.projectContext || activeRoom?.title || 'Discussion Room',
      output: msg.content,
      mode: 'squad',
    });
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const handleCopy = async (id: string, content: string) => {
    if (await copyText(content)) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Bilik Perbincangan AI' : 'AI Discussion Rooms'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isOwnerSession
              ? language === 'ms'
                ? 'Cipta bilik berasingan untuk projek syarikat & jemput Pengurus/Staf tertentu menyertai perbincangan bersama pakar AI.'
                : 'Create separate rooms for business projects and invite specific Managers/Staff to collaborate with AI specialists.'
              : language === 'ms'
              ? 'Anda dijemput oleh Pemilik untuk berbincang dalam bilik projek ini bersama pakar AI.'
              : 'You were invited by the Owner to collaborate with AI specialists inside these rooms.'}
          </p>
        </div>

        {isOwnerSession && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'ms' ? 'Bilik Projek Baru' : 'New Project Room'}</span>
          </button>
        )}
      </div>

      {visibleRooms.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {isOwnerSession
                ? language === 'ms'
                  ? 'Mulakan bilik pelbagai ejen pertama anda'
                  : 'Start your first multi-agent room'
                : language === 'ms'
                ? 'Tiada jemputan bilik AI buat masa ini'
                : 'No invited AI rooms at the moment'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isOwnerSession
                ? language === 'ms'
                  ? 'Jemput pakar AI dan pilih Pengurus atau Staf tertentu (jika perlu) ke dalam satu bilik khas untuk projek anda.'
                  : 'Invite AI specialists and optional Managers/Staff into a persistent room for a project.'
                : language === 'ms'
                ? 'Hanya staf atau pengurus yang dijemput secara khusus oleh Pemilik akan nampak bilik perbincangan AI di sini.'
                : 'Only staff or managers explicitly invited by the Owner can access AI discussion rooms.'}
            </p>
          </div>
          {isOwnerSession && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>{language === 'ms' ? 'Cipta Bilik AI' : 'Create Discussion Room'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
          {/* Room List Rail (Desktop) */}
          <aside className="hidden lg:flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden max-h-[calc(100vh-13rem)] sticky top-20">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {language === 'ms' ? 'Bilik Projek' : 'Project Rooms'}
              </span>
              <span className="text-xs font-mono text-slate-400 tabular-nums">{visibleRooms.length}</span>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {visibleRooms.map((room) => {
                const selected = room.id === activeRoom?.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      setActiveRoomId(room.id);
                      setComposerMode('all');
                      setError(null);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      selected
                        ? 'bg-blue-50/80 dark:bg-blue-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div
                      className={`text-sm font-semibold truncate ${
                        selected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {room.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {room.agentIds.length} AI
                      {(room.invitedStaffCodes?.length || 0) > 0
                        ? ` · ${room.invitedStaffCodes?.length} ${language === 'ms' ? 'staf dijemput' : 'staff invited'}`
                        : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Discussion Room */}
          {activeRoom && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[66vh]">
              {/* Mobile Room Switcher */}
              <div className="lg:hidden px-4 pt-3.5 pb-2 border-b border-slate-100 dark:border-slate-800/80">
                <select
                  aria-label="Select discussion room"
                  value={activeRoom.id}
                  onChange={(e) => {
                    setActiveRoomId(e.target.value);
                    setComposerMode('all');
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 min-h-[44px]"
                >
                  {visibleRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.agentIds.length} AI)
                    </option>
                  ))}
                </select>
              </div>

              {/* Room Header */}
              <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{participatingAgents.length} specialists in room</span>
                    {(activeRoom.invitedStaffCodes?.length || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          {language === 'ms' ? 'Staf Dijemput' : 'Invited'}:{' '}
                          {activeRoom.invitedStaffCodes?.join(', ')}
                        </span>
                      </>
                    )}
                    {isOwnerSession && activeRoom.useWorkspaceContext && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {workspaceToken ? 'Google Workspace live context active' : 'Workspace context enabled (connect in Admin)'}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    {activeRoom.title}
                  </h2>
                  {activeRoom.projectContext && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                      {activeRoom.projectContext}
                    </p>
                  )}
                  <div className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    Panel: {participatingAgents.map((a) => a.name).join(' · ')}
                  </div>
                </div>

                {isOwnerSession && (
                  <div className="flex items-center gap-2 shrink-0">
                    {activeRoom.useWorkspaceContext && !workspaceToken && user && (
                      <button
                        type="button"
                        onClick={() => void connectWorkspace()}
                        className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 min-h-[40px]"
                      >
                        Connect Workspace
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(activeRoom)}
                      aria-label="Edit room"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {confirmDeleteRoomId === activeRoom.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRoom(activeRoom.id)}
                        className="rounded-lg bg-red-600 hover:bg-red-700 px-3 py-2 text-xs font-semibold text-white min-h-[40px]"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRoomId(activeRoom.id)}
                        aria-label="Delete room"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:text-red-600 hover:border-red-300 min-h-[40px] min-w-[40px]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Message Feed */}
              <div className="flex-1 px-4 sm:px-6 py-5 space-y-4 overflow-y-auto">
                {loadingMessages ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Loading room conversation...</span>
                  </div>
                ) : activeMessages.length === 0 ? (
                  <div className="py-8 max-w-lg mx-auto text-center space-y-2">
                    <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Room ready for your team briefing
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      Post a question, challenge, or update below. All {participatingAgents.length} specialists will read the room context and build on each other&apos;s ideas.
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={
                        msg.senderType === 'user'
                          ? 'ml-auto max-w-2xl rounded-2xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 text-sm leading-relaxed'
                          : 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3'
                      }
                    >
                      {msg.senderType === 'user' ? (
                        <div className="space-y-1">
                          <div className="text-[11px] text-slate-300 font-medium">{msg.senderName}</div>
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800 text-xs">
                            <span className="font-semibold text-blue-700 dark:text-blue-400">
                              {msg.senderName}
                            </span>
                            <span className="text-slate-400">
                              {DIVISIONS.find(
                                (d) => d.id === allAgents.find((a) => a.id === msg.senderId)?.division
                              )?.shortLabel || 'Specialist'}
                            </span>
                          </div>

                          <MarkdownBlock content={msg.content} />

                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2">
                            {isOwnerSession && (
                              <button
                                type="button"
                                onClick={() => void handleSaveMessage(msg)}
                                disabled={Boolean(savedIds[msg.id])}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[36px] disabled:opacity-60"
                              >
                                {savedIds[msg.id] ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Saved</span>
                                  </>
                                ) : (
                                  <>
                                    <Bookmark className="w-3.5 h-3.5" />
                                    <span>Save</span>
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[36px]"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void shareContent(`${activeRoom.title} - ${msg.senderName}`, msg.content)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[36px]"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>Share</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                )}

                {runningAgentName && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>{runningAgentName} is responding to the room...</span>
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <div ref={endRef} />
              </div>

              {/* Target Specialist Selector + Composer */}
              <form
                onSubmit={(e) => void handleSend(e)}
                className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl space-y-2.5"
              >
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setComposerMode('all')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] ${
                      composerMode === 'all'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    All {participatingAgents.length} Respond
                  </button>
                  {participatingAgents.map((agent) => (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => setComposerMode(agent.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] ${
                        composerMode === agent.id
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      @{agent.name}
                    </button>
                  ))}
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      composerMode === 'all'
                        ? 'Ask the whole specialist panel...'
                        : `Ask ${participatingAgents.find((a) => a.id === composerMode)?.name || 'specialist'}...`
                    }
                    className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />

                  {supportsSpeech && (
                    <button
                      type="button"
                      onClick={toggleDictation}
                      aria-label={listening ? 'Stop dictation' : 'Voice dictation'}
                      className={`rounded-xl border min-h-[48px] min-w-[48px] flex items-center justify-center shrink-0 ${
                        listening
                          ? 'border-red-500 bg-red-50 text-red-600'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={Boolean(runningAgentName) || !input.trim()}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 min-h-[48px] flex items-center justify-center gap-2 text-sm font-semibold shrink-0"
                  >
                    {runningAgentName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}

      {/* Create / Edit Room Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingRoom ? 'Edit Discussion Room' : 'New Discussion Room'}
        >
          <div className="w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingRoom ? 'Edit Discussion Room' : 'New Project Discussion Room'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveRoomModal(e)} className="p-5 space-y-4 overflow-y-auto">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Room Name / Project
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Storefront Pricing Relaunch or Q2 Client Operations"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Project Context & Problem Statement
                </label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={formContext}
                  onChange={(e) => setFormContext(e.target.value)}
                  placeholder="Give the invited specialists shared context (goals, budget, constraints, or customer issue)..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formUseWorkspace}
                  onChange={(e) => setFormUseWorkspace(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-blue-600"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Share live Google Workspace summary with this room
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    When Workspace is connected, specialists can reference your recent emails, upcoming meetings, and open tasks.
                  </div>
                </div>
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Invite Specialists ({formAgentIds.length}/6 selected)
                  </span>
                  <input
                    type="search"
                    value={agentSearch}
                    onChange={(e) => setAgentSearch(e.target.value)}
                    placeholder="Filter agents..."
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {filteredModalAgents.map((agent) => {
                    const selected = formAgentIds.includes(agent.id);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => toggleFormAgent(agent.id)}
                        className={`text-left rounded-xl border px-3 py-2.5 transition-colors min-h-[44px] ${
                          selected
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {agent.name}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {DIVISIONS.find((d) => d.id === agent.division)?.shortLabel || agent.division}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Invite Staff / Industry Managers (Exception for Owner) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {language === 'ms'
                      ? `Jemput Pengurus / Staf ke Grup AI (${formInvitedStaffCodes.length} dipilih)`
                      : `Invite Managers / Staff to AI Room (${formInvitedStaffCodes.length} selected)`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {language === 'ms'
                    ? 'Hanya staf atau pengurus industri yang ditanda di sini akan nampak bilik AI ini dalam akaun mereka.'
                    : 'Only staff or managers checked here will be able to see and chat in this AI room.'}
                </p>
                {invitableStaffOptions.length === 0 ? (
                  <div className="text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
                    {language === 'ms'
                      ? 'Tiada profil staf aktif ditemui dalam unit operasi.'
                      : 'No active staff profiles configured in operations yet.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {invitableStaffOptions.map((st) => {
                      const checked = formInvitedStaffCodes.includes(st.code);
                      return (
                        <button
                          key={st.code}
                          type="button"
                          onClick={() => toggleFormStaffCode(st.code)}
                          className={`text-left rounded-xl border px-3 py-2 transition-colors ${
                            checked
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {st.name} ({st.code})
                            </span>
                            {checked && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {st.role} · {st.unitName}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRoom || !formTitle.trim()}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
                >
                  {savingRoom ? 'Saving...' : editingRoom ? 'Save Changes' : 'Create Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
