import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BUILT_IN_AGENTS } from '../data/agents';
import {
  auth,
  db,
  getWorkspaceToken,
  googleProvider,
  handleFirestoreError,
  isFirestoreUnavailableError,
  OperationType,
  setWorkspaceToken,
} from '../lib/firebase';
import {
  AgentSpec,
  AppLanguage,
  BusinessOSState,
  BusinessWorkspaceSummary,
  DiscussionRoom,
  DivisionId,
  IndustryBlueprintId,
  OpsModuleCode,
  OpsOrgTier,
  RoomMessage,
  SavedAgentRun,
} from '../types/agency';
import {
  createBlueprintState,
  createStarterGroupOrganization,
  normalizeBusinessOS,
} from '../data/businessBlueprints';

const LOCAL_CUSTOM_AGENTS_KEY = 'wayline_custom_agents_v1';
const LOCAL_RUNS_KEY = 'wayline_agent_runs_v1';
const LOCAL_PINNED_KEY = 'wayline_pinned_agents_v1';
const LOCAL_ROOMS_KEY = 'wayline_discussion_rooms_v1';
const LOCAL_ROOM_MESSAGES_KEY = 'wayline_room_messages_v1';
const LOCAL_BUSINESS_OS_KEY = 'wayline_business_os_v1';
const LOCAL_WORKSPACES_MAP_KEY = 'wayline_workspaces_map_v1';
const LOCAL_ACTIVE_WORKSPACE_KEY = 'wayline_active_workspace_v1';
const LOCAL_NEUTRAL_MIGRATION_KEY = 'wayline_hq_neutral_migrated_v2';
const LOCAL_LANGUAGE_KEY = 'wayline_language_v1';

const VALID_DIVISIONS: ReadonlySet<DivisionId> = new Set([
  'engineering',
  'design',
  'marketing',
  'product',
  'project-management',
  'research',
  'sales',
  'finance',
  'paid-media',
  'game-development',
  'gis',
  'healthcare',
  'academic',
  'integrations',
]);

function safeIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 100);
}

interface CustomAgentInput {
  name: string;
  division: DivisionId;
  tagline: string;
  personality: string;
  processes: string[];
  deliverableTitle: string;
  deliverablePrompt: string;
  androidHighlight: string;
  systemPrompt: string;
}

interface SaveRunInput {
  agentId: string;
  agentName: string;
  division: DivisionId;
  title: string;
  prompt: string;
  output: string;
  mode: 'single' | 'squad';
}

interface CreateRoomInput {
  title: string;
  projectContext: string;
  agentIds: string[];
  useWorkspaceContext: boolean;
}

interface AddRoomMessageInput {
  senderType: 'user' | 'agent';
  senderId: string;
  senderName: string;
  content: string;
}

interface CreateWorkspaceOptions {
  tier?: OpsOrgTier;
  parentWorkspaceId?: string;
  allowedModules?: OpsModuleCode[];
  allowPayrollInHr?: boolean;
}

interface AgencyContextValue {
  user: User | null;
  authReady: boolean;
  cloudLoading: boolean;
  workspaceToken: string | null;
  allAgents: AgentSpec[];
  customAgents: AgentSpec[];
  pinnedAgentIds: string[];
  savedRuns: SavedAgentRun[];
  discussionRooms: DiscussionRoom[];
  roomMessagesByRoom: Record<string, RoomMessage[]>;
  businessOS: BusinessOSState;
  workspaces: BusinessWorkspaceSummary[];
  workspacesById: Record<string, BusinessOSState>;
  activeWorkspaceId: string;
  standaloneUnitId: string | null;
  setStandaloneUnitId: (id: string | null) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  signInWithGoogle: () => Promise<string | null>;
  connectWorkspace: () => Promise<string | null>;
  disconnectWorkspaceToken: () => void;
  signOutUser: () => Promise<void>;
  getAuthIdToken: () => Promise<string | null>;
  togglePinAgent: (agentId: string) => Promise<void>;
  createCustomAgent: (input: CustomAgentInput) => Promise<AgentSpec>;
  deleteCustomAgent: (agentId: string) => Promise<void>;
  saveAgentRun: (input: SaveRunInput) => Promise<SavedAgentRun>;
  deleteAgentRun: (runId: string) => Promise<void>;
  createDiscussionRoom: (input: CreateRoomInput) => Promise<DiscussionRoom>;
  updateDiscussionRoom: (roomId: string, patch: Partial<CreateRoomInput>) => Promise<void>;
  deleteDiscussionRoom: (roomId: string) => Promise<void>;
  loadRoomMessages: (roomId: string) => Promise<RoomMessage[]>;
  addRoomMessage: (roomId: string, input: AddRoomMessageInput) => Promise<RoomMessage>;
  saveBusinessOS: (nextState: BusinessOSState) => Promise<void>;
  updateWorkspaceById: (workspaceId: string, nextState: BusinessOSState) => Promise<void>;
  switchBusinessWorkspace: (workspaceId: string) => Promise<void>;
  createBusinessWorkspace: (
    businessName: string,
    blueprintId: IndustryBlueprintId,
    options?: CreateWorkspaceOptions
  ) => Promise<string>;
  deleteBusinessWorkspace: (workspaceId: string) => Promise<void>;
  importBusinessWorkspace: (rawState: Partial<BusinessOSState>, createAsNew?: boolean) => Promise<void>;
}

const AgencyContext = createContext<AgencyContextValue | null>(null);

function readUnitQueryParam(): string | null {
  try {
    const unit = new URLSearchParams(window.location.search).get('unit');
    return unit && /^[a-zA-Z0-9_\-]+$/.test(unit) ? unit : null;
  } catch {
    return null;
  }
}

function buildInitialWorkspacesMap(): Record<string, BusinessOSState> {
  const migrated = localStorage.getItem(LOCAL_NEUTRAL_MIGRATION_KEY) === '1';
  const savedMap = readLocalJson<Record<string, BusinessOSState>>(LOCAL_WORKSPACES_MAP_KEY, {});
  const legacy = readLocalJson<BusinessOSState | null>(LOCAL_BUSINESS_OS_KEY, null);
  const starter = createStarterGroupOrganization();

  if (!migrated) {
    localStorage.setItem(LOCAL_NEUTRAL_MIGRATION_KEY, '1');
    const isOldUntouchedCarwash =
      !savedMap.default ||
      (savedMap.default.industryId === 'carwash-roadtax-cafe' &&
        savedMap.default.businessName === 'One-Stop Car Service' &&
        (savedMap.default.sales || []).length === 0);

    if (isOldUntouchedCarwash) {
      const merged = { ...starter };
      Object.entries(savedMap).forEach(([k, v]) => {
        if (k !== 'default' && v) {
          merged[k] = normalizeBusinessOS(v);
        }
      });
      localStorage.setItem(LOCAL_WORKSPACES_MAP_KEY, JSON.stringify(merged));
      localStorage.setItem(LOCAL_ACTIVE_WORKSPACE_KEY, 'default');
      return merged;
    }
  }

  if (Object.keys(savedMap).length === 0) {
    if (legacy && legacy.industryId !== 'carwash-roadtax-cafe') {
      return { ...starter, default: normalizeBusinessOS(legacy) };
    }
    return starter;
  }

  const out: Record<string, BusinessOSState> = {};
  Object.keys(savedMap).forEach((k) => {
    out[k] = normalizeBusinessOS(savedMap[k]);
  });
  if (!out.default) out.default = starter.default;
  return out;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const AgencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [workspaceToken, setWorkspaceTokenState] = useState<string | null>(() => getWorkspaceToken());

  const [customAgents, setCustomAgents] = useState<AgentSpec[]>(() =>
    readLocalJson<AgentSpec[]>(LOCAL_CUSTOM_AGENTS_KEY, [])
  );
  const [pinnedAgentIds, setPinnedAgentIds] = useState<string[]>(() =>
    readLocalJson<string[]>(LOCAL_PINNED_KEY, ['frontend-wizard', 'android-architect', 'reality-checker'])
  );
  const [savedRuns, setSavedRuns] = useState<SavedAgentRun[]>(() =>
    readLocalJson<SavedAgentRun[]>(LOCAL_RUNS_KEY, [])
  );
  const [discussionRooms, setDiscussionRooms] = useState<DiscussionRoom[]>(() =>
    readLocalJson<DiscussionRoom[]>(LOCAL_ROOMS_KEY, [])
  );
  const [roomMessagesByRoom, setRoomMessagesByRoom] = useState<Record<string, RoomMessage[]>>(() =>
    readLocalJson<Record<string, RoomMessage[]>>(LOCAL_ROOM_MESSAGES_KEY, {})
  );
  const [standaloneUnitId, setStandaloneUnitId] = useState<string | null>(() => readUnitQueryParam());
  const [localWorkspacesMap, setLocalWorkspacesMap] = useState<Record<string, BusinessOSState>>(() =>
    buildInitialWorkspacesMap()
  );
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    const fromQuery = readUnitQueryParam();
    if (fromQuery) return fromQuery;
    const saved = localStorage.getItem(LOCAL_ACTIVE_WORKSPACE_KEY);
    return saved && /^[a-zA-Z0-9_\-]+$/.test(saved) ? saved : 'default';
  });
  const [businessOS, setBusinessOS] = useState<BusinessOSState>(() => {
    const initialMap = buildInitialWorkspacesMap();
    const fromQuery = readUnitQueryParam();
    const savedId = fromQuery || localStorage.getItem(LOCAL_ACTIVE_WORKSPACE_KEY) || 'default';
    return normalizeBusinessOS(initialMap[savedId] || initialMap.default || createBlueprintState('neutral-hq'));
  });
  const [cloudWorkspacesMap, setCloudWorkspacesMap] = useState<Record<string, BusinessOSState>>({});
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem(LOCAL_LANGUAGE_KEY);
    return saved === 'en' ? 'en' : 'ms';
  });

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    localStorage.setItem(LOCAL_LANGUAGE_KEY, lang);
  }, []);

  useEffect(() => {
    localStorage.setItem(LOCAL_CUSTOM_AGENTS_KEY, JSON.stringify(customAgents));
  }, [customAgents]);

  useEffect(() => {
    localStorage.setItem(LOCAL_PINNED_KEY, JSON.stringify(pinnedAgentIds));
  }, [pinnedAgentIds]);

  useEffect(() => {
    localStorage.setItem(LOCAL_RUNS_KEY, JSON.stringify(savedRuns));
  }, [savedRuns]);

  useEffect(() => {
    localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(discussionRooms));
  }, [discussionRooms]);

  useEffect(() => {
    localStorage.setItem(LOCAL_ROOM_MESSAGES_KEY, JSON.stringify(roomMessagesByRoom));
  }, [roomMessagesByRoom]);

  useEffect(() => {
    localStorage.setItem(LOCAL_BUSINESS_OS_KEY, JSON.stringify(businessOS));
    localStorage.setItem(LOCAL_WORKSPACES_MAP_KEY, JSON.stringify(localWorkspacesMap));
    localStorage.setItem(LOCAL_ACTIVE_WORKSPACE_KEY, activeWorkspaceId);
  }, [activeWorkspaceId, businessOS, localWorkspacesMap]);

  const loadCloudData = useCallback(async (currentUser: User) => {
    setCloudLoading(true);
    const uid = currentUser.uid;
    const userRef = doc(db, 'users', uid);

    try {
      try {
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          const localPinned = readLocalJson<string[]>(LOCAL_PINNED_KEY, ['frontend-wizard', 'android-architect']);
          await setDoc(userRef, {
            ownerId: uid,
            email: clampStr(currentUser.email || '', 200),
            pinnedAgentIds: localPinned.slice(0, 50),
            preferredDivision: 'all',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setPinnedAgentIds(localPinned.slice(0, 50));
        } else {
          const data = userSnap.data();
          const remotePinned = Array.isArray(data.pinnedAgentIds)
            ? (data.pinnedAgentIds as string[]).slice(0, 50)
            : [];
          setPinnedAgentIds(remotePinned);
        }
      } catch (error) {
        if (isFirestoreUnavailableError(error)) {
          console.warn('Firestore unavailable while loading profile; continuing with cached data.');
          return;
        }
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }

    try {
      const agentsQ = query(
        collection(db, 'users', uid, 'customAgents'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const agentsSnap = await getDocs(agentsQ);
      const loadedAgents: AgentSpec[] = agentsSnap.docs.map((d) => {
        const data = d.data();
        const div = VALID_DIVISIONS.has(data.division as DivisionId)
          ? (data.division as DivisionId)
          : 'engineering';
        const processes =
          Array.isArray(data.processes) && data.processes.length > 0
            ? (data.processes as string[])
            : ['Clarify goal and execute step by step.'];
        return {
          id: d.id,
          name: String(data.name || 'Custom Agent'),
          division: div,
          tagline: String(data.tagline || ''),
          personality: String(data.personality || ''),
          processes,
          deliverables: [
            {
              id: `${d.id}-deliv`,
              title: String(data.deliverableTitle || 'Deliverable Brief'),
              description: 'Custom agent starter workflow',
              promptTemplate: String(data.deliverablePrompt || ''),
            },
          ],
          androidHighlight: String(data.androidHighlight || 'Mobile-ready deliverable output.'),
          systemPrompt: String(data.systemPrompt || ''),
          isCustom: true,
          createdAt: safeIso(data.createdAt),
        };
      });
      setCustomAgents(loadedAgents);
    } catch (error) {
      if (isFirestoreUnavailableError(error)) {
        console.warn('Firestore unavailable while loading customAgents; using local cache.');
      } else {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/customAgents`);
      }
    }

    try {
      const runsQ = query(
        collection(db, 'users', uid, 'agentRuns'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const runsSnap = await getDocs(runsQ);
      const loadedRuns: SavedAgentRun[] = runsSnap.docs.map((d) => {
        const data = d.data();
        const div = VALID_DIVISIONS.has(data.division as DivisionId)
          ? (data.division as DivisionId)
          : 'engineering';
        return {
          id: d.id,
          agentId: String(data.agentId || ''),
          agentName: String(data.agentName || 'Agent'),
          division: div,
          title: String(data.title || 'Saved Output'),
          prompt: String(data.prompt || ''),
          output: String(data.output || ''),
          mode: data.mode === 'squad' ? 'squad' : 'single',
          createdAt: safeIso(data.createdAt),
        };
      });
      setSavedRuns(loadedRuns);
    } catch (error) {
      if (isFirestoreUnavailableError(error)) {
        console.warn('Firestore unavailable while loading agentRuns; using local cache.');
      } else {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/agentRuns`);
      }
    }

    try {
      const roomsQ = query(
        collection(db, 'users', uid, 'discussionRooms'),
        where('ownerId', '==', uid),
        limit(30)
      );
      const roomsSnap = await getDocs(roomsQ);
      const loadedRooms: DiscussionRoom[] = roomsSnap.docs
        .map((d) => {
          const data = d.data();
          const agentIds = Array.isArray(data.agentIds)
            ? (data.agentIds as string[]).filter(Boolean).slice(0, 6)
            : ['product-strategist'];
          return {
            id: d.id,
            title: String(data.title || 'Project Room'),
            projectContext: String(data.projectContext || ''),
            agentIds: agentIds.length > 0 ? agentIds : ['product-strategist'],
            useWorkspaceContext: Boolean(data.useWorkspaceContext),
            createdAt: safeIso(data.createdAt),
            updatedAt: safeIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setDiscussionRooms(loadedRooms);
    } catch (error) {
      if (isFirestoreUnavailableError(error)) {
        console.warn('Firestore unavailable while loading discussionRooms; using local cache.');
      } else {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/discussionRooms`);
      }
    }

    try {
      const wsQ = query(
        collection(db, 'users', uid, 'businessWorkspaces'),
        where('ownerId', '==', uid),
        limit(50)
      );
      const wsSnap = await getDocs(wsQ);
      const queryUnit = readUnitQueryParam();
      const preferredId = queryUnit || localStorage.getItem(LOCAL_ACTIVE_WORKSPACE_KEY) || 'default';

      if (wsSnap.empty) {
        const starterMap = buildInitialWorkspacesMap();
        const seededMap: Record<string, BusinessOSState> = {};
        for (const [wsId, wsState] of Object.entries(starterMap)) {
          const norm = normalizeBusinessOS(wsState);
          seededMap[wsId] = norm;
          const stateJson = JSON.stringify(norm).slice(0, 490000);
          await setDoc(doc(db, 'users', uid, 'businessWorkspaces', wsId), {
            ownerId: uid,
            businessName: clampStr(norm.businessName || 'Workspace', 120) || 'Workspace',
            industryId: clampStr(norm.industryId || 'neutral-hq', 60) || 'neutral-hq',
            stateJson,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const activeTarget = seededMap[preferredId] ? preferredId : 'default';
        setCloudWorkspacesMap(seededMap);
        setActiveWorkspaceId(activeTarget);
        setBusinessOS(seededMap[activeTarget] || seededMap.default);
      } else {
        const parsedMap: Record<string, BusinessOSState> = {};

        wsSnap.docs.forEach((d) => {
          const data = d.data();
          if (typeof data.stateJson === 'string') {
            parsedMap[d.id] = normalizeBusinessOS(JSON.parse(data.stateJson) as BusinessOSState);
          } else {
            parsedMap[d.id] = createBlueprintState((data.industryId as IndustryBlueprintId) || 'neutral-hq');
          }
        });

        // If user only had the old untouched stock 'One-Stop Car Service' default, upgrade cleanly to neutral HQ
        const def = parsedMap.default;
        if (
          def &&
          def.industryId === 'carwash-roadtax-cafe' &&
          def.businessName === 'One-Stop Car Service' &&
          (def.sales || []).length === 0 &&
          Object.keys(parsedMap).length === 1
        ) {
          const starter = createStarterGroupOrganization();
          for (const [wsId, wsState] of Object.entries(starter)) {
            const norm = normalizeBusinessOS(wsState);
            parsedMap[wsId] = norm;
            await setDoc(doc(db, 'users', uid, 'businessWorkspaces', wsId), {
              ownerId: uid,
              businessName: clampStr(norm.businessName || 'Workspace', 120) || 'Workspace',
              industryId: clampStr(norm.industryId || 'neutral-hq', 60) || 'neutral-hq',
              stateJson: JSON.stringify(norm).slice(0, 490000),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        const activeTarget = parsedMap[preferredId]
          ? preferredId
          : parsedMap.default
          ? 'default'
          : Object.keys(parsedMap)[0];

        setCloudWorkspacesMap(parsedMap);
        if (activeTarget) {
          setActiveWorkspaceId(activeTarget);
          setBusinessOS(parsedMap[activeTarget]);
        }
      }
      } catch (error) {
        if (isFirestoreUnavailableError(error)) {
          console.warn('Firestore unavailable while loading workspaces; using local cache.');
        } else {
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/businessWorkspaces`);
        }
      }
    } finally {
      setCloudLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadCloudData(nextUser);
      } else {
        setWorkspaceToken(null);
        setWorkspaceTokenState(null);
        setCustomAgents(readLocalJson<AgentSpec[]>(LOCAL_CUSTOM_AGENTS_KEY, []));
        setPinnedAgentIds(
          readLocalJson<string[]>(LOCAL_PINNED_KEY, ['frontend-wizard', 'android-architect', 'reality-checker'])
        );
        setSavedRuns(readLocalJson<SavedAgentRun[]>(LOCAL_RUNS_KEY, []));
        setDiscussionRooms(readLocalJson<DiscussionRoom[]>(LOCAL_ROOMS_KEY, []));
        setRoomMessagesByRoom(readLocalJson<Record<string, RoomMessage[]>>(LOCAL_ROOM_MESSAGES_KEY, {}));
        const localMap = buildInitialWorkspacesMap();
        setLocalWorkspacesMap(localMap);
        const queryUnit = readUnitQueryParam();
        const savedId = queryUnit || localStorage.getItem(LOCAL_ACTIVE_WORKSPACE_KEY) || 'default';
        const resolvedId = localMap[savedId] ? savedId : 'default';
        setActiveWorkspaceId(resolvedId);
        setBusinessOS(normalizeBusinessOS(localMap[resolvedId] || createBlueprintState('neutral-hq')));
      }
    });
    return unsubscribe;
  }, [loadCloudData]);

  const signInWithGoogle = useCallback(async (): Promise<string | null> => {
    const result = await signInWithPopup(auth, googleProvider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const token = cred?.accessToken ?? null;
    if (token) {
      setWorkspaceToken(token);
      setWorkspaceTokenState(token);
    }
    return token;
  }, []);

  const connectWorkspace = useCallback(async (): Promise<string | null> => {
    const result = await signInWithPopup(auth, googleProvider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const token = cred?.accessToken ?? null;
    if (!token) {
      throw new Error('Google sign-in completed, but Workspace permissions were not granted.');
    }
    setWorkspaceToken(token);
    setWorkspaceTokenState(token);
    return token;
  }, []);

  const disconnectWorkspaceToken = useCallback(() => {
    setWorkspaceToken(null);
    setWorkspaceTokenState(null);
  }, []);

  const signOutUser = useCallback(async () => {
    setWorkspaceToken(null);
    setWorkspaceTokenState(null);
    await signOut(auth);
  }, []);

  const getAuthIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const togglePinAgent = useCallback(
    async (agentId: string) => {
      const cleanId = clampStr(agentId, 100);
      if (!cleanId) return;

      const exists = pinnedAgentIds.includes(cleanId);
      const nextPinned = exists
        ? pinnedAgentIds.filter((id) => id !== cleanId)
        : [cleanId, ...pinnedAgentIds].slice(0, 50);

      setPinnedAgentIds(nextPinned);

      if (user) {
        const path = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            pinnedAgentIds: nextPinned,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
        }
      }
    },
    [pinnedAgentIds, user]
  );

  const createCustomAgent = useCallback(
    async (input: CustomAgentInput): Promise<AgentSpec> => {
      const id = makeDocId('custom');
      const division: DivisionId = VALID_DIVISIONS.has(input.division) ? input.division : 'engineering';
      const name = clampStr(input.name || 'Custom Specialist', 80) || 'Custom Specialist';
      const tagline = clampStr(input.tagline || 'Specialized custom agent', 220) || 'Specialized custom agent';
      const personality =
        clampStr(input.personality || 'Focused, practical, and direct.', 1500) ||
        'Focused, practical, and direct.';
      const cleanProcesses = input.processes
        .map((p) => clampStr(p, 300))
        .filter(Boolean)
        .slice(0, 10);
      const processes = cleanProcesses.length > 0 ? cleanProcesses : ['Understand brief and output concrete steps.'];
      const deliverableTitle = clampStr(input.deliverableTitle || 'Actionable Brief', 100) || 'Actionable Brief';
      const deliverablePrompt =
        clampStr(input.deliverablePrompt || `Help me with ${name}: [describe task]`, 1000) ||
        `Help me with ${name}: [describe task]`;
      const androidHighlight = clampStr(
        input.androidHighlight || 'Formatted for fast mobile review and one-tap sharing.',
        220
      );
      const systemPrompt =
        clampStr(
          input.systemPrompt ||
            `# ${name}\n\n## Identity & Personality\n${personality}\n\n## Core Process\n${processes
              .map((p, idx) => `${idx + 1}. ${p}`)
              .join('\n')}`,
          6000
        ) || `# ${name}`;

      const nowIso = new Date().toISOString();
      const newAgent: AgentSpec = {
        id,
        name,
        division,
        tagline,
        personality,
        processes,
        deliverables: [
          {
            id: `${id}-deliv`,
            title: deliverableTitle,
            description: 'Custom workflow starter',
            promptTemplate: deliverablePrompt,
          },
        ],
        androidHighlight,
        systemPrompt,
        isCustom: true,
        createdAt: nowIso,
      };

      if (user) {
        const path = `users/${user.uid}/customAgents/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'customAgents', id), {
            ownerId: user.uid,
            name,
            division,
            tagline,
            personality,
            processes,
            deliverableTitle,
            deliverablePrompt,
            androidHighlight,
            systemPrompt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.CREATE, path);
          }
        }
      }

      setCustomAgents((prev) => [newAgent, ...prev]);
      return newAgent;
    },
    [user]
  );

  const deleteCustomAgent = useCallback(
    async (agentId: string) => {
      if (user) {
        const path = `users/${user.uid}/customAgents/${agentId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'customAgents', agentId));
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.DELETE, path);
          }
        }
      }
      setCustomAgents((prev) => prev.filter((a) => a.id !== agentId));
    },
    [user]
  );

  const saveAgentRun = useCallback(
    async (input: SaveRunInput): Promise<SavedAgentRun> => {
      const id = makeDocId('run');
      const division: DivisionId = VALID_DIVISIONS.has(input.division) ? input.division : 'engineering';
      const agentId = clampStr(input.agentId || 'agent', 100) || 'agent';
      const agentName = clampStr(input.agentName || 'Agent', 100) || 'Agent';
      const title = clampStr(input.title || `${agentName} Output`, 160) || 'Saved Output';
      const prompt = clampStr(input.prompt || '(Quick Run)', 4000) || '(Quick Run)';
      const output = clampStr(input.output || '', 24000) || 'No output';
      const mode: 'single' | 'squad' = input.mode === 'squad' ? 'squad' : 'single';
      const nowIso = new Date().toISOString();

      const saved: SavedAgentRun = {
        id,
        agentId,
        agentName,
        division,
        title,
        prompt,
        output,
        mode,
        createdAt: nowIso,
      };

      if (user) {
        const path = `users/${user.uid}/agentRuns/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'agentRuns', id), {
            ownerId: user.uid,
            agentId,
            agentName,
            division,
            title,
            prompt,
            output,
            mode,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.CREATE, path);
          }
        }
      }

      setSavedRuns((prev) => [saved, ...prev]);
      return saved;
    },
    [user]
  );

  const deleteAgentRun = useCallback(
    async (runId: string) => {
      if (user) {
        const path = `users/${user.uid}/agentRuns/${runId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'agentRuns', runId));
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.DELETE, path);
          }
        }
      }
      setSavedRuns((prev) => prev.filter((r) => r.id !== runId));
    },
    [user]
  );

  const createDiscussionRoom = useCallback(
    async (input: CreateRoomInput): Promise<DiscussionRoom> => {
      const id = makeDocId('room');
      const title = clampStr(input.title || 'Project War Room', 120) || 'Project War Room';
      const projectContext = clampStr(input.projectContext || '', 3000);
      const cleanIds = input.agentIds
        .map((a) => clampStr(a, 100))
        .filter(Boolean)
        .slice(0, 6);
      const agentIds = cleanIds.length > 0 ? cleanIds : ['product-manager', 'frontend-wizard'];
      const useWorkspaceContext = Boolean(input.useWorkspaceContext);
      const nowIso = new Date().toISOString();

      const room: DiscussionRoom = {
        id,
        title,
        projectContext,
        agentIds,
        useWorkspaceContext,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (user) {
        const path = `users/${user.uid}/discussionRooms/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'discussionRooms', id), {
            ownerId: user.uid,
            title,
            projectContext,
            agentIds,
            useWorkspaceContext,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.CREATE, path);
          }
        }
      }

      setDiscussionRooms((prev) => [room, ...prev]);
      setRoomMessagesByRoom((prev) => ({ ...prev, [id]: prev[id] || [] }));
      return room;
    },
    [user]
  );

  const updateDiscussionRoom = useCallback(
    async (roomId: string, patch: Partial<CreateRoomInput>) => {
      const existing = discussionRooms.find((r) => r.id === roomId);
      if (!existing) return;

      const title = clampStr(patch.title ?? existing.title, 120) || existing.title;
      const projectContext = clampStr(patch.projectContext ?? existing.projectContext, 3000);
      const rawIds = patch.agentIds ?? existing.agentIds;
      const cleanIds = rawIds.map((a) => clampStr(a, 100)).filter(Boolean).slice(0, 6);
      const agentIds = cleanIds.length > 0 ? cleanIds : existing.agentIds;
      const useWorkspaceContext =
        patch.useWorkspaceContext !== undefined ? Boolean(patch.useWorkspaceContext) : existing.useWorkspaceContext;
      const updatedAt = new Date().toISOString();

      if (user) {
        const path = `users/${user.uid}/discussionRooms/${roomId}`;
        try {
          await updateDoc(doc(db, 'users', user.uid, 'discussionRooms', roomId), {
            title,
            projectContext,
            agentIds,
            useWorkspaceContext,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
        }
      }

      setDiscussionRooms((prev) =>
        prev
          .map((r) =>
            r.id === roomId ? { ...r, title, projectContext, agentIds, useWorkspaceContext, updatedAt } : r
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
    },
    [discussionRooms, user]
  );

  const deleteDiscussionRoom = useCallback(
    async (roomId: string) => {
      if (user) {
        const path = `users/${user.uid}/discussionRooms/${roomId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'discussionRooms', roomId));
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.DELETE, path);
          }
        }
      }
      setDiscussionRooms((prev) => prev.filter((r) => r.id !== roomId));
      setRoomMessagesByRoom((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
    },
    [user]
  );

  const loadRoomMessages = useCallback(
    async (roomId: string): Promise<RoomMessage[]> => {
      if (!user) {
        return roomMessagesByRoom[roomId] || [];
      }

      const path = `users/${user.uid}/discussionRooms/${roomId}/messages`;
      try {
        const msgsQ = query(
          collection(db, 'users', user.uid, 'discussionRooms', roomId, 'messages'),
          where('ownerId', '==', user.uid),
          where('roomId', '==', roomId),
          limit(100)
        );
        const snap = await getDocs(msgsQ);
        const loaded: RoomMessage[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              roomId: String(data.roomId || roomId),
              senderType: data.senderType === 'agent' ? ('agent' as const) : ('user' as const),
              senderId: String(data.senderId || 'user'),
              senderName: String(data.senderName || 'Participant'),
              content: String(data.content || ''),
              createdAt: safeIso(data.createdAt),
            };
          })
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

        setRoomMessagesByRoom((prev) => ({ ...prev, [roomId]: loaded }));
        return loaded;
      } catch (error) {
        if (isFirestoreUnavailableError(error)) {
          return roomMessagesByRoom[roomId] || [];
        }
        handleFirestoreError(error, OperationType.LIST, path);
      }
    },
    [roomMessagesByRoom, user]
  );

  const addRoomMessage = useCallback(
    async (roomId: string, input: AddRoomMessageInput): Promise<RoomMessage> => {
      const id = makeDocId('msg');
      const senderType = input.senderType === 'agent' ? 'agent' : 'user';
      const senderId = clampStr(input.senderId || (senderType === 'user' ? 'owner' : 'agent'), 100) || 'owner';
      const senderName = clampStr(input.senderName || 'Participant', 100) || 'Participant';
      const content = clampStr(input.content || '', 20000) || ' ';
      const nowIso = new Date().toISOString();

      const msg: RoomMessage = {
        id,
        roomId,
        senderType,
        senderId,
        senderName,
        content,
        createdAt: nowIso,
      };

      if (user) {
        const msgPath = `users/${user.uid}/discussionRooms/${roomId}/messages/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'discussionRooms', roomId, 'messages', id), {
            ownerId: user.uid,
            roomId,
            senderType,
            senderId,
            senderName,
            content,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.CREATE, msgPath);
          }
        }
      }

      setRoomMessagesByRoom((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] || []), msg],
      }));
      return msg;
    },
    [user]
  );

  const persistWorkspaceDoc = useCallback(
    async (wsId: string, state: BusinessOSState, makeActive = true) => {
      const normalized = normalizeBusinessOS({
        ...state,
        updatedAt: new Date().toISOString(),
      });
      if (makeActive || wsId === activeWorkspaceId) {
        if (makeActive) setActiveWorkspaceId(wsId);
        setBusinessOS(normalized);
      }
      setLocalWorkspacesMap((prev) => ({ ...prev, [wsId]: normalized }));

      if (user) {
        const path = `users/${user.uid}/businessWorkspaces/${wsId}`;
        const ref = doc(db, 'users', user.uid, 'businessWorkspaces', wsId);
        const stateJson = JSON.stringify(normalized).slice(0, 490000);
        const businessName = clampStr(normalized.businessName || 'My Business', 120) || 'My Business';
        const industryId = clampStr(normalized.industryId || 'neutral-hq', 60) || 'neutral-hq';

        try {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, {
              businessName,
              industryId,
              stateJson,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              businessName,
              industryId,
              stateJson,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setCloudWorkspacesMap((prev) => ({ ...prev, [wsId]: normalized }));
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
        }
      }
    },
    [activeWorkspaceId, user]
  );

  const saveBusinessOS = useCallback(
    async (nextState: BusinessOSState) => {
      await persistWorkspaceDoc(activeWorkspaceId || 'default', nextState, true);
    },
    [activeWorkspaceId, persistWorkspaceDoc]
  );

  const updateWorkspaceById = useCallback(
    async (workspaceId: string, nextState: BusinessOSState) => {
      await persistWorkspaceDoc(workspaceId, nextState, workspaceId === activeWorkspaceId);
    },
    [activeWorkspaceId, persistWorkspaceDoc]
  );

  const switchBusinessWorkspace = useCallback(
    async (workspaceId: string) => {
      const cleanId = workspaceId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 100);
      if (!cleanId) return;
      if (user) {
        if (cloudWorkspacesMap[cleanId]) {
          setActiveWorkspaceId(cleanId);
          setBusinessOS(normalizeBusinessOS(cloudWorkspacesMap[cleanId]));
          return;
        }
        const path = `users/${user.uid}/businessWorkspaces/${cleanId}`;
        try {
          const snap = await getDoc(doc(db, 'users', user.uid, 'businessWorkspaces', cleanId));
          if (snap.exists()) {
            const data = snap.data();
            const parsed =
              typeof data.stateJson === 'string'
                ? normalizeBusinessOS(JSON.parse(data.stateJson) as BusinessOSState)
                : createBlueprintState('neutral-hq');
            setCloudWorkspacesMap((prev) => ({ ...prev, [cleanId]: parsed }));
            setActiveWorkspaceId(cleanId);
            setBusinessOS(parsed);
          }
        } catch (error) {
          if (isFirestoreUnavailableError(error)) {
            if (localWorkspacesMap[cleanId]) {
              setActiveWorkspaceId(cleanId);
              setBusinessOS(normalizeBusinessOS(localWorkspacesMap[cleanId]));
            }
          } else {
            handleFirestoreError(error, OperationType.GET, path);
          }
        }
      } else if (localWorkspacesMap[cleanId]) {
        setActiveWorkspaceId(cleanId);
        setBusinessOS(normalizeBusinessOS(localWorkspacesMap[cleanId]));
      }
    },
    [cloudWorkspacesMap, localWorkspacesMap, user]
  );

  const createBusinessWorkspace = useCallback(
    async (
      businessName: string,
      blueprintId: IndustryBlueprintId,
      options?: CreateWorkspaceOptions
    ): Promise<string> => {
      const wsId = makeDocId('biz');
      const fresh = createBlueprintState(blueprintId);
      const named: BusinessOSState = normalizeBusinessOS({
        ...fresh,
        businessName: clampStr(businessName || fresh.businessName, 120) || fresh.businessName,
        tier: options?.tier || (options?.parentWorkspaceId && options.parentWorkspaceId !== 'default' ? 'division' : 'subsidiary'),
        parentWorkspaceId: options?.parentWorkspaceId || 'default',
        allowedModules: options?.allowedModules || fresh.allowedModules,
        allowPayrollInHr:
          typeof options?.allowPayrollInHr === 'boolean' ? options.allowPayrollInHr : fresh.allowPayrollInHr,
      });
      await persistWorkspaceDoc(wsId, named, false);
      return wsId;
    },
    [persistWorkspaceDoc]
  );

  const deleteBusinessWorkspace = useCallback(
    async (workspaceId: string) => {
      if (!workspaceId || workspaceId === 'default') return;
      if (user) {
        const path = `users/${user.uid}/businessWorkspaces/${workspaceId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'businessWorkspaces', workspaceId));
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.DELETE, path);
          }
        }
        setCloudWorkspacesMap((prev) => {
          const next = { ...prev };
          delete next[workspaceId];
          return next;
        });
      }
      setLocalWorkspacesMap((prev) => {
        const next = { ...prev };
        delete next[workspaceId];
        return next;
      });
      if (activeWorkspaceId === workspaceId) {
        await switchBusinessWorkspace('default');
      }
    },
    [activeWorkspaceId, switchBusinessWorkspace, user]
  );

  const importBusinessWorkspace = useCallback(
    async (rawState: Partial<BusinessOSState>, createAsNew = false) => {
      const normalized = normalizeBusinessOS(rawState);
      const targetId = createAsNew ? makeDocId('biz') : activeWorkspaceId || 'default';
      await persistWorkspaceDoc(targetId, normalized, true);
    },
    [activeWorkspaceId, persistWorkspaceDoc]
  );

  const workspacesById = useMemo<Record<string, BusinessOSState>>(() => {
    if (user && Object.keys(cloudWorkspacesMap).length > 0) {
      return cloudWorkspacesMap;
    }
    return localWorkspacesMap;
  }, [cloudWorkspacesMap, localWorkspacesMap, user]);

  const workspaces = useMemo<BusinessWorkspaceSummary[]>(() => {
    return Object.entries(workspacesById).map(([id, st]) => ({
      id,
      businessName: st.businessName,
      industryId: st.industryId,
      tier: st.tier,
      parentWorkspaceId: st.parentWorkspaceId,
      allowedModules: st.allowedModules,
      updatedAt: st.updatedAt,
    }));
  }, [workspacesById]);

  const allAgents = useMemo(() => [...customAgents, ...BUILT_IN_AGENTS], [customAgents]);

  const value = useMemo<AgencyContextValue>(
    () => ({
      user,
      authReady,
      cloudLoading,
      workspaceToken,
      allAgents,
      customAgents,
      pinnedAgentIds,
      savedRuns,
      discussionRooms,
      roomMessagesByRoom,
      businessOS,
      workspaces,
      workspacesById,
      activeWorkspaceId,
      standaloneUnitId,
      setStandaloneUnitId,
      language,
      setLanguage,
      signInWithGoogle,
      connectWorkspace,
      disconnectWorkspaceToken,
      signOutUser,
      getAuthIdToken,
      togglePinAgent,
      createCustomAgent,
      deleteCustomAgent,
      saveAgentRun,
      deleteAgentRun,
      createDiscussionRoom,
      updateDiscussionRoom,
      deleteDiscussionRoom,
      loadRoomMessages,
      addRoomMessage,
      saveBusinessOS,
      updateWorkspaceById,
      switchBusinessWorkspace,
      createBusinessWorkspace,
      deleteBusinessWorkspace,
      importBusinessWorkspace,
    }),
    [
      user,
      authReady,
      cloudLoading,
      workspaceToken,
      allAgents,
      customAgents,
      pinnedAgentIds,
      savedRuns,
      discussionRooms,
      roomMessagesByRoom,
      businessOS,
      workspaces,
      workspacesById,
      activeWorkspaceId,
      standaloneUnitId,
      setStandaloneUnitId,
      language,
      setLanguage,
      signInWithGoogle,
      connectWorkspace,
      disconnectWorkspaceToken,
      signOutUser,
      getAuthIdToken,
      togglePinAgent,
      createCustomAgent,
      deleteCustomAgent,
      saveAgentRun,
      deleteAgentRun,
      createDiscussionRoom,
      updateDiscussionRoom,
      deleteDiscussionRoom,
      loadRoomMessages,
      addRoomMessage,
      saveBusinessOS,
      updateWorkspaceById,
      switchBusinessWorkspace,
      createBusinessWorkspace,
      deleteBusinessWorkspace,
      importBusinessWorkspace,
    ]
  );

  return <AgencyContext.Provider value={value}>{children}</AgencyContext.Provider>;
};

export function useAgency(): AgencyContextValue {
  const ctx = useContext(AgencyContext);
  if (!ctx) {
    throw new Error('useAgency must be used inside AgencyProvider');
  }
  return ctx;
}
