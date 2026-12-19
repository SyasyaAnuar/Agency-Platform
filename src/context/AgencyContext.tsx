import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FirebaseError } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BUILT_IN_AGENTS } from '../data/agents';
import {
  auth,
  basicGoogleProvider,
  db,
  ensureAuthPersistence,
  getWorkspaceToken,
  handleFirestoreError,
  isFirestoreUnavailableError,
  OperationType,
  setWorkspaceToken,
  workspaceGoogleProvider,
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
  OpsStaffMember,
  OpsWorkChatGroup,
  OpsWorkChatMessage,
  RoomMessage,
  SavedAgentRun,
  SharedOrgEventItem,
  SharedOrgMemberItem,
  SharedOrgSummary,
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
  invitedStaffCodes?: string[];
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
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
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
  portalMode: 'none' | 'general' | 'industry' | 'unit';
  industryScopeId: string | null;
  loggedInStaffId: string | null;
  loggedInStaff: OpsStaffMember | null;
  bossPortalBypass: boolean;
  isOwnerSession: boolean;
  requiresPortalLogin: boolean;
  signInStaffByCredentials: (
    staffCode: string,
    pin: string,
    targetWorkspaceId?: string
  ) => Promise<{ ok: boolean; error?: string; staff?: OpsStaffMember }>;
  unlockBossPortal: (pin: string) => { ok: boolean; error?: string };
  signOutStaffSession: () => void;
  enterPortalMode: (mode: 'general' | 'industry' | 'unit', scopeId?: string) => Promise<void>;
  exitPortalToHQ: () => Promise<void>;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  signInWithGoogle: () => Promise<string | null>;
  signInWithGoogleRedirect: () => Promise<void>;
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
  sharedOrg: SharedOrgSummary | null;
  sharedMembers: SharedOrgMemberItem[];
  sharedEvents: SharedOrgEventItem[];
  sharedChatGroups: OpsWorkChatGroup[];
  sharedChatMessages: OpsWorkChatMessage[];
  createSharedOrg: (orgName: string) => Promise<SharedOrgSummary | null>;
  inviteSharedOrgEmail: (email: string) => Promise<void>;
  removeSharedOrgEmail: (email: string, memberUid?: string) => Promise<void>;
  updateSharedOrgMemberRole: (memberUid: string, nextRole: 'admin' | 'staff') => Promise<void>;
  createSharedChatGroup: (group: Omit<OpsWorkChatGroup, 'id' | 'createdAt'> & { id?: string }) => Promise<OpsWorkChatGroup | null>;
  updateSharedChatGroupMembers: (groupId: string, memberStaffCodes: string[]) => Promise<void>;
  deleteSharedChatGroup: (groupId: string) => Promise<void>;
  sendSharedChatMessage: (msg: Omit<OpsWorkChatMessage, 'id' | 'createdAt'> & { id?: string }) => Promise<OpsWorkChatMessage | null>;
  escalateSharedChatMessage: (messageId: string) => Promise<void>;
  deleteSharedChatMessage: (messageId: string) => Promise<void>;
  publishSharedOrgEvent: (input: {
    unitId: string;
    eventType: SharedOrgEventItem['eventType'];
    refNo: string;
    summary: string;
    amount: number;
    status: string;
    customerName?: string;
    plateOrRef?: string;
    workerNames?: string[];
    paymentSummary?: string;
    createdByName?: string;
  }) => Promise<void>;
  allocateUniqueReceiptNo: (unitId: string, prefix?: string) => Promise<string>;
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

function readIndustryQueryParam(): string | null {
  try {
    const ind = new URLSearchParams(window.location.search).get('industry');
    return ind && /^[a-zA-Z0-9_\-]+$/.test(ind) ? ind : null;
  } catch {
    return null;
  }
}

function readPortalQueryParam(): boolean {
  try {
    const p = new URLSearchParams(window.location.search).get('portal');
    const stf = new URLSearchParams(window.location.search).get('staff');
    return p === '1' || p === 'true' || stf === '1' || stf === 'true';
  } catch {
    return false;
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
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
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
  const [industryScopeId, setIndustryScopeId] = useState<string | null>(() => readIndustryQueryParam());
  const [portalMode, setPortalMode] = useState<'none' | 'general' | 'industry' | 'unit'>(() => {
    if (readUnitQueryParam()) return 'unit';
    if (readIndustryQueryParam()) return 'industry';
    if (readPortalQueryParam()) return 'general';
    return 'none';
  });
  const [loggedInStaffId, setLoggedInStaffId] = useState<string | null>(null);
  const [bossPortalBypass, setBossPortalBypass] = useState<boolean>(false);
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
  const [sharedOrg, setSharedOrg] = useState<SharedOrgSummary | null>(null);
  const [sharedMembers, setSharedMembers] = useState<SharedOrgMemberItem[]>([]);
  const [sharedEvents, setSharedEvents] = useState<SharedOrgEventItem[]>([]);
  const [sharedChatGroups, setSharedChatGroups] = useState<OpsWorkChatGroup[]>([]);
  const [sharedChatMessages, setSharedChatMessages] = useState<OpsWorkChatMessage[]>([]);
  const [sharedAiRooms, setSharedAiRooms] = useState<DiscussionRoom[]>([]);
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
          const invitedStaffCodes = Array.isArray(data.invitedStaffCodes)
            ? (data.invitedStaffCodes as string[]).map((c) => String(c).toUpperCase()).filter(Boolean).slice(0, 25)
            : [];
          return {
            id: d.id,
            title: String(data.title || 'Project Room'),
            projectContext: String(data.projectContext || ''),
            agentIds: agentIds.length > 0 ? agentIds : ['product-strategist'],
            useWorkspaceContext: Boolean(data.useWorkspaceContext),
            invitedStaffCodes,
            sharedOrgId: typeof data.sharedOrgId === 'string' ? data.sharedOrgId : undefined,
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

      // Discover any shared multi-staff organization owned by or inviting currentUser
      try {
        const ownedQ = query(collection(db, 'orgs'), where('ownerUid', '==', uid), limit(5));
        const ownedSnap = await getDocs(ownedQ);
        let orgDocSnap = ownedSnap.docs[0] || null;
        if (!orgDocSnap && currentUser.email) {
          const invitedQ = query(
            collection(db, 'orgs'),
            where('memberEmails', 'array-contains', currentUser.email.toLowerCase()),
            limit(5)
          );
          const invitedSnap = await getDocs(invitedQ);
          orgDocSnap = invitedSnap.docs[0] || null;
        }
        if (orgDocSnap) {
          const orgData = orgDocSnap.data();
          const orgId = orgDocSnap.id;
          const memberRef = doc(db, 'orgs', orgId, 'members', uid);
          const memberSnap = await getDoc(memberRef);
          let role: 'owner' | 'admin' | 'staff' = orgData.ownerUid === uid ? 'owner' : 'staff';
          let linkedStaffId = '';
          if (!memberSnap.exists()) {
            await setDoc(memberRef, {
              orgId,
              uid,
              email: clampStr(currentUser.email || '', 200),
              displayName: clampStr(currentUser.displayName || currentUser.email || 'Staf', 100),
              role,
              linkedStaffId: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const md = memberSnap.data();
            if (md.role === 'owner' || md.role === 'admin' || md.role === 'staff') {
              role = md.role;
            }
            linkedStaffId = String(md.linkedStaffId || '');
          }
          setSharedOrg({
            orgId,
            name: String(orgData.name || 'Pasukan Syarikat'),
            ownerUid: String(orgData.ownerUid || uid),
            memberEmails: Array.isArray(orgData.memberEmails) ? (orgData.memberEmails as string[]) : [],
            role,
            linkedStaffId,
          });
        } else {
          setSharedOrg(null);
        }
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Could not inspect shared org:', error);
        }
      }
    } finally {
      setCloudLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void ensureAuthPersistence()
      .then(() => getRedirectResult(auth))
      .then((redirectResult) => {
        if (!active || !redirectResult?.user) return;
        setUser(redirectResult.user);
        setAuthError(null);
        const cred = GoogleAuthProvider.credentialFromResult(redirectResult);
        if (cred?.accessToken) {
          setWorkspaceToken(cred.accessToken);
          setWorkspaceTokenState(cred.accessToken);
        }
      })
      .catch((err) => {
        if (!active) return;
        const code = err instanceof FirebaseError ? err.code : '';
        if (code && code !== 'auth/no-auth-event') {
          setAuthError(
            language === 'ms'
              ? `Log masuk redirect tidak selesai (${code}). Sila cuba buka aplikasi dalam pelayar web Chrome/Safari dan log masuk semula.`
              : `Redirect sign-in could not complete (${code}). Please try signing in from your main browser.`
          );
        }
      });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthError(null);
        void loadCloudData(nextUser);
      } else {
        setSharedOrg(null);
        setSharedMembers([]);
        setSharedEvents([]);
        setSharedChatGroups([]);
        setSharedChatMessages([]);
        setSharedAiRooms([]);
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
    return () => {
      active = false;
      unsubscribe();
    };
  }, [language, loadCloudData]);

  // Real-time onSnapshot listener for shared multi-staff operational events
  useEffect(() => {
    if (!user || !sharedOrg?.orgId) {
      setSharedEvents([]);
      return;
    }
    const eventsQ = query(
      collection(db, 'orgs', sharedOrg.orgId, 'events'),
      where('orgId', '==', sharedOrg.orgId),
      orderBy('updatedAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      eventsQ,
      (snap) => {
        const list: SharedOrgEventItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orgId: String(data.orgId || sharedOrg.orgId),
            unitId: String(data.unitId || 'default'),
            createdByUid: String(data.createdByUid || ''),
            createdByName: String(data.createdByName || 'Staf'),
            eventType: (data.eventType as SharedOrgEventItem['eventType']) || 'sale',
            refNo: String(data.refNo || ''),
            summary: String(data.summary || ''),
            amount: Number(data.amount || 0),
            status: String(data.status || 'Active'),
            customerName: String(data.customerName || ''),
            plateOrRef: String(data.plateOrRef || ''),
            workerNames: Array.isArray(data.workerNames) ? (data.workerNames as string[]).slice(0, 2) : [],
            paymentSummary: String(data.paymentSummary || ''),
            createdAt: safeIso(data.createdAt),
            updatedAt: safeIso(data.updatedAt),
          };
        });
        setSharedEvents(list);
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Shared org events listener error:', error);
        }
      }
    );
    return () => unsub();
  }, [sharedOrg?.orgId, user]);

  // Real-time onSnapshot listener for registered org members (Owner / Admin / Staff)
  useEffect(() => {
    if (!user || !sharedOrg?.orgId) {
      setSharedMembers([]);
      return;
    }
    const membersQ = query(
      collection(db, 'orgs', sharedOrg.orgId, 'members'),
      where('orgId', '==', sharedOrg.orgId),
      limit(50)
    );
    const unsub = onSnapshot(
      membersQ,
      (snap) => {
        const list: SharedOrgMemberItem[] = snap.docs.map((d) => {
          const data = d.data();
          const roleVal = data.role === 'owner' || data.role === 'admin' ? data.role : 'staff';
          return {
            uid: String(data.uid || d.id),
            email: String(data.email || '').toLowerCase(),
            displayName: String(data.displayName || data.email || 'Staf'),
            role: roleVal,
            linkedStaffId: String(data.linkedStaffId || ''),
            updatedAt: safeIso(data.updatedAt),
          };
        });
        setSharedMembers(list);
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Shared org members listener error:', error);
        }
      }
    );
    return () => unsub();
  }, [sharedOrg?.orgId, user]);

  // Real-time onSnapshot listeners for in-app Staff-ID chat groups & messages
  useEffect(() => {
    if (!user || !sharedOrg?.orgId) {
      setSharedChatGroups([]);
      setSharedChatMessages([]);
      return;
    }
    const groupsQ = query(
      collection(db, 'orgs', sharedOrg.orgId, 'chatGroups'),
      where('orgId', '==', sharedOrg.orgId),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const msgsQ = query(
      collection(db, 'orgs', sharedOrg.orgId, 'chatMessages'),
      where('orgId', '==', sharedOrg.orgId),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubGroups = onSnapshot(
      groupsQ,
      (snap) => {
        const list: OpsWorkChatGroup[] = snap.docs.map((d) => {
          const data = d.data();
          const scope =
            data.autoScope === 'division' ||
            data.autoScope === 'industry' ||
            data.autoScope === 'all' ||
            data.autoScope === 'custom'
              ? data.autoScope
              : 'division';
          return {
            id: d.id,
            name: String(data.name || 'Grup Kerja'),
            description: String(data.description || ''),
            autoScope: scope,
            divisionId: String(data.divisionId || ''),
            divisionName: String(data.divisionName || ''),
            industryId: (data.industryId as IndustryBlueprintId) || undefined,
            memberStaffCodes: Array.isArray(data.memberStaffCodes)
              ? (data.memberStaffCodes as string[])
              : [],
            createdByName: String(data.createdByName || 'Pengurusan'),
            createdByStaffCode: String(data.createdByStaffCode || ''),
            createdAt: safeIso(data.createdAt),
          };
        });
        setSharedChatGroups(list);
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Shared chat groups listener error:', error);
        }
      }
    );
    const unsubMsgs = onSnapshot(
      msgsQ,
      (snap) => {
        const list: OpsWorkChatMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            groupId: String(data.groupId || ''),
            divisionId: String(data.divisionId || ''),
            divisionName: String(data.divisionName || ''),
            industryId: (data.industryId as IndustryBlueprintId) || undefined,
            senderId: String(data.senderUid || ''),
            senderStaffCode: String(data.senderStaffCode || ''),
            senderName: String(data.senderName || 'Staf'),
            senderRole: String(data.senderRole || 'Operasi'),
            channel: (data.channel as OpsWorkChatMessage['channel']) || 'Umum',
            text: String(data.text || ''),
            refTag: String(data.refTag || '') || undefined,
            escalatedToOwner: Boolean(data.escalatedToOwner),
            createdAt: safeIso(data.createdAt),
          };
        });
        setSharedChatMessages(list);
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Shared chat messages listener error:', error);
        }
      }
    );
    return () => {
      unsubGroups();
      unsubMsgs();
    };
  }, [sharedOrg?.orgId, user]);

  // Real-time onSnapshot listener for Owner-created AI rooms shared with invited Staff/Managers
  useEffect(() => {
    if (!user || !sharedOrg?.orgId) {
      setSharedAiRooms([]);
      return;
    }
    const aiRoomsQ = query(
      collection(db, 'orgs', sharedOrg.orgId, 'aiRooms'),
      where('orgId', '==', sharedOrg.orgId),
      limit(30)
    );
    const unsub = onSnapshot(
      aiRoomsQ,
      (snap) => {
        const list: DiscussionRoom[] = snap.docs
          .map((d) => {
            const data = d.data();
            const agentIds = Array.isArray(data.agentIds)
              ? (data.agentIds as string[]).filter(Boolean).slice(0, 6)
              : ['product-strategist'];
            const invitedStaffCodes = Array.isArray(data.invitedStaffCodes)
              ? (data.invitedStaffCodes as string[]).map((c) => String(c).toUpperCase()).filter(Boolean).slice(0, 25)
              : [];
            return {
              id: d.id,
              title: String(data.title || 'AI Room'),
              projectContext: String(data.projectContext || ''),
              agentIds: agentIds.length > 0 ? agentIds : ['product-strategist'],
              useWorkspaceContext: Boolean(data.useWorkspaceContext),
              invitedStaffCodes,
              sharedOrgId: sharedOrg.orgId,
              createdAt: safeIso(data.createdAt),
              updatedAt: safeIso(data.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        setSharedAiRooms(list);
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Shared AI rooms listener error:', error);
        }
      }
    );
    return () => unsub();
  }, [sharedOrg?.orgId, user]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const formatAuthFailure = useCallback(
    (err: unknown): string => {
      const code = err instanceof FirebaseError ? err.code : '';
      const rawMsg = err instanceof Error ? err.message : String(err);
      const isStandalone =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(display-mode: standalone)').matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone === true);

      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        return language === 'ms'
          ? `Domain "${host}" belum dibenarkan di Firebase Auth. Sila buka melalui pautan rasmi atau tambah domain ini di Firebase Console → Authentication → Settings → Authorized domains.`
          : `Domain "${host}" is not allowlisted in Firebase Auth Authorized Domains.`;
      }
      if (code === 'auth/popup-blocked') {
        return language === 'ms'
          ? 'Tetingkap popup log masuk disekat oleh pelayar. Klik "Cuba Mod Redirect" di sebelah untuk log masuk.'
          : 'Sign-in popup was blocked by your browser. Tap "Try Redirect Sign-In" to continue.';
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        if (isStandalone) {
          return language === 'ms'
            ? 'Dalam mod aplikasi yang dimuat turun (PWA), popup Google kadangkala gagal memulangkan sesi selepas selesai. Klik "Cuba Mod Redirect" di sebelah atau log masuk di pelayar Chrome/Safari dahulu.'
            : 'In installed PWA mode, Google popup sign-in may fail to return the session back to the app window. Tap "Try Redirect Sign-In" or sign in via Chrome/Safari first.';
        }
        return language === 'ms'
          ? 'Tetingkap log masuk Google ditutup sebelum sesi berjaya disahkan. Jika anda sudah tekan Benarkan tetapi masih tidak log masuk, cuba klik "Cuba Mod Redirect".'
          : 'Google sign-in window closed before completing authentication. If you already approved access, try "Try Redirect Sign-In".';
      }
      if (code === 'auth/network-request-failed') {
        return language === 'ms'
          ? 'Sambungan internet terganggu semasa log masuk Google. Sila semak rangkaian dan cuba lagi.'
          : 'Network error during Google sign-in. Please check your connection and retry.';
      }
      return language === 'ms'
        ? `Log masuk Google gagal (${code || rawMsg}). Cuba tekan "Cuba Mod Redirect" atau buka dalam pelayar Chrome/Safari.`
        : `Google sign-in failed (${code || rawMsg}). Try Redirect Sign-In or open in Chrome/Safari.`;
    },
    [language]
  );

  const signInWithGoogleRedirect = useCallback(async (): Promise<void> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await ensureAuthPersistence();
      await signInWithRedirect(auth, basicGoogleProvider);
    } catch (err) {
      setAuthError(formatAuthFailure(err));
      setAuthLoading(false);
    }
  }, [formatAuthFailure]);

  const signInWithGoogle = useCallback(async (): Promise<string | null> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await ensureAuthPersistence();
      const result = await signInWithPopup(auth, basicGoogleProvider);
      setUser(result.user);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const token = cred?.accessToken ?? null;
      if (token) {
        setWorkspaceToken(token);
        setWorkspaceTokenState(token);
      }
      return token;
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, basicGoogleProvider);
          return null;
        } catch (redirErr) {
          setAuthError(formatAuthFailure(redirErr));
          return null;
        }
      }
      setAuthError(formatAuthFailure(err));
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [formatAuthFailure]);

  const connectWorkspace = useCallback(async (): Promise<string | null> => {
    await ensureAuthPersistence();
    const result = await signInWithPopup(auth, workspaceGoogleProvider);
    setUser(result.user);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const token = cred?.accessToken ?? null;
    if (!token) {
      throw new Error(
        language === 'ms'
          ? 'Log masuk selesai tetapi kebenaran Google Workspace (Gmail/Drive/Calendar) tidak diberikan.'
          : 'Google sign-in completed, but Workspace permissions were not granted.'
      );
    }
    setWorkspaceToken(token);
    setWorkspaceTokenState(token);
    return token;
  }, [language]);

  const disconnectWorkspaceToken = useCallback(() => {
    setWorkspaceToken(null);
    setWorkspaceTokenState(null);
  }, []);

  const signOutUser = useCallback(async () => {
    setWorkspaceToken(null);
    setWorkspaceTokenState(null);
    setAuthError(null);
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
      const invitedStaffCodes = Array.from(
        new Set(
          (input.invitedStaffCodes || [])
            .map((c) => clampStr(c.toUpperCase(), 30))
            .filter(Boolean)
        )
      ).slice(0, 25);
      const canMirrorToOrg =
        Boolean(user && sharedOrg?.orgId) &&
        (sharedOrg?.role === 'owner' || sharedOrg?.role === 'admin') &&
        invitedStaffCodes.length > 0;
      const roomSharedOrgId = canMirrorToOrg ? sharedOrg?.orgId : undefined;
      const nowIso = new Date().toISOString();

      const room: DiscussionRoom = {
        id,
        title,
        projectContext,
        agentIds,
        useWorkspaceContext,
        invitedStaffCodes,
        sharedOrgId: roomSharedOrgId,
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
            invitedStaffCodes,
            sharedOrgId: roomSharedOrgId || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.CREATE, path);
          }
        }

        if (canMirrorToOrg && sharedOrg?.orgId) {
          try {
            await setDoc(doc(db, 'orgs', sharedOrg.orgId, 'aiRooms', id), {
              orgId: sharedOrg.orgId,
              ownerUid: sharedOrg.ownerUid,
              title,
              projectContext,
              agentIds,
              useWorkspaceContext,
              invitedStaffCodes,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            if (!isFirestoreUnavailableError(error)) {
              console.warn('Could not mirror AI room to shared org:', error);
            }
          }
        }
      }

      setDiscussionRooms((prev) => [room, ...prev]);
      setRoomMessagesByRoom((prev) => ({ ...prev, [id]: prev[id] || [] }));
      return room;
    },
    [sharedOrg?.orgId, sharedOrg?.ownerUid, sharedOrg?.role, user]
  );

  const updateDiscussionRoom = useCallback(
    async (roomId: string, patch: Partial<CreateRoomInput>) => {
      const existing =
        discussionRooms.find((r) => r.id === roomId) ||
        sharedAiRooms.find((r) => r.id === roomId);
      if (!existing) return;

      const title = clampStr(patch.title ?? existing.title, 120) || existing.title;
      const projectContext = clampStr(patch.projectContext ?? existing.projectContext, 3000);
      const rawIds = patch.agentIds ?? existing.agentIds;
      const cleanIds = rawIds.map((a) => clampStr(a, 100)).filter(Boolean).slice(0, 6);
      const agentIds = cleanIds.length > 0 ? cleanIds : existing.agentIds;
      const useWorkspaceContext =
        patch.useWorkspaceContext !== undefined ? Boolean(patch.useWorkspaceContext) : existing.useWorkspaceContext;
      const rawInvited = patch.invitedStaffCodes ?? existing.invitedStaffCodes ?? [];
      const invitedStaffCodes = Array.from(
        new Set(rawInvited.map((c) => clampStr(c.toUpperCase(), 30)).filter(Boolean))
      ).slice(0, 25);
      const canMirrorToOrg =
        Boolean(user && sharedOrg?.orgId) &&
        (sharedOrg?.role === 'owner' || sharedOrg?.role === 'admin') &&
        invitedStaffCodes.length > 0;
      const roomSharedOrgId = canMirrorToOrg ? sharedOrg?.orgId : undefined;
      const updatedAt = new Date().toISOString();

      if (user) {
        const path = `users/${user.uid}/discussionRooms/${roomId}`;
        try {
          const userRoomRef = doc(db, 'users', user.uid, 'discussionRooms', roomId);
          const userRoomSnap = await getDoc(userRoomRef);
          if (userRoomSnap.exists()) {
            await updateDoc(userRoomRef, {
              title,
              projectContext,
              agentIds,
              useWorkspaceContext,
              invitedStaffCodes,
              sharedOrgId: roomSharedOrgId || '',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
        }

        if (sharedOrg?.orgId && (sharedOrg.role === 'owner' || sharedOrg.role === 'admin')) {
          const orgRoomRef = doc(db, 'orgs', sharedOrg.orgId, 'aiRooms', roomId);
          try {
            const orgRoomSnap = await getDoc(orgRoomRef);
            if (invitedStaffCodes.length > 0) {
              if (orgRoomSnap.exists()) {
                await updateDoc(orgRoomRef, {
                  title,
                  projectContext,
                  agentIds,
                  useWorkspaceContext,
                  invitedStaffCodes,
                  updatedAt: serverTimestamp(),
                });
              } else {
                await setDoc(orgRoomRef, {
                  orgId: sharedOrg.orgId,
                  ownerUid: sharedOrg.ownerUid,
                  title,
                  projectContext,
                  agentIds,
                  useWorkspaceContext,
                  invitedStaffCodes,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } else if (orgRoomSnap.exists()) {
              await deleteDoc(orgRoomRef);
            }
          } catch (error) {
            if (!isFirestoreUnavailableError(error)) {
              console.warn('Could not sync AI room update to shared org:', error);
            }
          }
        }
      }

      setDiscussionRooms((prev) =>
        prev
          .map((r) =>
            r.id === roomId
              ? {
                  ...r,
                  title,
                  projectContext,
                  agentIds,
                  useWorkspaceContext,
                  invitedStaffCodes,
                  sharedOrgId: roomSharedOrgId,
                  updatedAt,
                }
              : r
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
    },
    [discussionRooms, sharedAiRooms, sharedOrg?.orgId, sharedOrg?.ownerUid, sharedOrg?.role, user]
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
        if (sharedOrg?.orgId && (sharedOrg.role === 'owner' || sharedOrg.role === 'admin')) {
          try {
            await deleteDoc(doc(db, 'orgs', sharedOrg.orgId, 'aiRooms', roomId));
          } catch (error) {
            if (!isFirestoreUnavailableError(error)) {
              console.warn('Could not delete shared AI room:', error);
            }
          }
        }
      }
      setDiscussionRooms((prev) => prev.filter((r) => r.id !== roomId));
      setSharedAiRooms((prev) => prev.filter((r) => r.id !== roomId));
      setRoomMessagesByRoom((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
    },
    [sharedOrg?.orgId, sharedOrg?.role, user]
  );

  const loadRoomMessages = useCallback(
    async (roomId: string): Promise<RoomMessage[]> => {
      if (!user) {
        return roomMessagesByRoom[roomId] || [];
      }

      const targetRoom =
        sharedAiRooms.find((r) => r.id === roomId) ||
        discussionRooms.find((r) => r.id === roomId);
      const useOrgCollection = Boolean(
        sharedOrg?.orgId &&
          (targetRoom?.sharedOrgId === sharedOrg.orgId || sharedOrg.role === 'staff')
      );

      if (useOrgCollection && sharedOrg?.orgId) {
        const orgPath = `orgs/${sharedOrg.orgId}/aiRooms/${roomId}/messages`;
        try {
          const msgsQ = query(
            collection(db, 'orgs', sharedOrg.orgId, 'aiRooms', roomId, 'messages'),
            where('orgId', '==', sharedOrg.orgId),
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
          if (!isFirestoreUnavailableError(error)) {
            console.warn(`Could not load shared AI room messages (${orgPath}):`, error);
          }
          if (sharedOrg.role === 'staff') {
            return roomMessagesByRoom[roomId] || [];
          }
        }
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
    [discussionRooms, roomMessagesByRoom, sharedAiRooms, sharedOrg?.orgId, sharedOrg?.role, user]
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

      const targetRoom =
        discussionRooms.find((r) => r.id === roomId) ||
        sharedAiRooms.find((r) => r.id === roomId);
      const isPersonalOwnerRoom = Boolean(discussionRooms.some((r) => r.id === roomId));
      const shouldWriteOrg = Boolean(
        user &&
          sharedOrg?.orgId &&
          (targetRoom?.sharedOrgId === sharedOrg.orgId ||
            (targetRoom?.invitedStaffCodes && targetRoom.invitedStaffCodes.length > 0) ||
            sharedOrg.role === 'staff')
      );

      if (user) {
        if (isPersonalOwnerRoom && (!sharedOrg || sharedOrg.ownerUid === user.uid || sharedOrg.role !== 'staff')) {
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

        if (shouldWriteOrg && sharedOrg?.orgId) {
          try {
            await setDoc(doc(db, 'orgs', sharedOrg.orgId, 'aiRooms', roomId, 'messages', id), {
              orgId: sharedOrg.orgId,
              roomId,
              senderUid: user.uid,
              senderType,
              senderId,
              senderName,
              content,
              createdAt: serverTimestamp(),
            });
          } catch (error) {
            if (!isFirestoreUnavailableError(error)) {
              console.warn('Could not persist message to shared AI room:', error);
            }
          }
        }
      }

      setRoomMessagesByRoom((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] || []), msg],
      }));
      return msg;
    },
    [discussionRooms, sharedAiRooms, sharedOrg, user]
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

  const createSharedOrg = useCallback(
    async (orgName: string): Promise<SharedOrgSummary | null> => {
      if (!user) return null;
      const orgId = `org_${user.uid.slice(0, 12)}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const cleanName = clampStr(orgName || businessOS.businessName || 'Pasukan Syarikat', 120);
      const emailLower = (user.email || '').toLowerCase();
      const memberEmails = emailLower ? [emailLower] : [];
      try {
        const orgRef = doc(db, 'orgs', orgId);
        const snap = await getDoc(orgRef);
        if (!snap.exists()) {
          await setDoc(orgRef, {
            ownerUid: user.uid,
            name: cleanName,
            memberEmails,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(doc(db, 'orgs', orgId, 'members', user.uid), {
          orgId,
          uid: user.uid,
          email: clampStr(emailLower, 200),
          displayName: clampStr(user.displayName || emailLower || 'Pemilik', 100),
          role: 'owner',
          linkedStaffId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const unitId = (activeWorkspaceId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 100);
        await setDoc(doc(db, 'orgs', orgId, 'units', unitId), {
          orgId,
          ownerUid: user.uid,
          businessName: clampStr(businessOS.businessName || cleanName, 120),
          industryId: clampStr(businessOS.industryId || 'neutral-hq', 60),
          currency: clampStr(businessOS.currency || 'RM', 10),
          entityALabel: clampStr(businessOS.entityALabel || 'Operasi Utama', 80),
          entityBLabel: clampStr(businessOS.entityBLabel || 'Unit Sekunder', 80),
          recordCodeLabel: clampStr(businessOS.recordCodeLabel || 'No. Plat / Rujukan', 80),
          expiryCategoryLabel: clampStr(businessOS.expiryCategoryLabel || 'Roadtax / Lesen', 80),
          fridayBreakStart: businessOS.fridayBreak?.startTime || '12:45',
          fridayBreakEnd: businessOS.fridayBreak?.endTime || '14:45',
          blockCashierOnFridayBreak: businessOS.fridayBreak?.blockCashierCheckout ?? true,
          staffCount: businessOS.staff.length,
          activeWashKeysCount: (businessOS.washKeys || []).filter((k) => k.stage !== 'Serah').length,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const summary: SharedOrgSummary = {
          orgId,
          name: cleanName,
          ownerUid: user.uid,
          memberEmails,
          role: 'owner',
          linkedStaffId: '',
        };
        setSharedOrg(summary);
        return summary;
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.CREATE, `orgs/${orgId}`);
        }
        return null;
      }
    },
    [activeWorkspaceId, businessOS, user]
  );

  const inviteSharedOrgEmail = useCallback(
    async (rawEmail: string) => {
      if (!user || !sharedOrg) return;
      if (sharedOrg.role !== 'owner' && sharedOrg.role !== 'admin') {
        throw new Error('Hanya Pemilik atau Admin sahaja dibenarkan mendaftar e-mel staf.');
      }
      const cleanEmail = clampStr(rawEmail.toLowerCase(), 200);
      if (!cleanEmail || !cleanEmail.includes('@')) return;
      const nextEmails = Array.from(new Set([...sharedOrg.memberEmails, cleanEmail])).slice(0, 25);
      try {
        await updateDoc(doc(db, 'orgs', sharedOrg.orgId), {
          ...(sharedOrg.ownerUid === user.uid ? { name: sharedOrg.name } : {}),
          memberEmails: nextEmails,
          updatedAt: serverTimestamp(),
        });
        setSharedOrg((prev) => (prev ? { ...prev, memberEmails: nextEmails } : null));
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `orgs/${sharedOrg.orgId}`);
        }
      }
    },
    [sharedOrg, user]
  );

  const removeSharedOrgEmail = useCallback(
    async (rawEmail: string, memberUid?: string) => {
      if (!user || !sharedOrg) return;
      if (sharedOrg.role !== 'owner' && sharedOrg.role !== 'admin') {
        throw new Error('Hanya Pemilik atau Admin sahaja dibenarkan memadam akaun e-mel staf.');
      }
      const cleanEmail = clampStr(rawEmail.toLowerCase(), 200);
      const ownerMember = sharedMembers.find((m) => m.uid === sharedOrg.ownerUid);
      if (ownerMember && ownerMember.email.toLowerCase() === cleanEmail) {
        throw new Error('E-mel Pemilik utama tidak boleh dipadam.');
      }
      const targetMember =
        (memberUid ? sharedMembers.find((m) => m.uid === memberUid) : undefined) ||
        sharedMembers.find((m) => m.email.toLowerCase() === cleanEmail);
      if (targetMember && targetMember.uid === sharedOrg.ownerUid) {
        throw new Error('Akaun Pemilik utama tidak boleh dipadam.');
      }
      if (targetMember && targetMember.role === 'admin' && sharedOrg.role !== 'owner') {
        throw new Error('Hanya Pemilik utama boleh memadam akaun Admin.');
      }

      const nextEmails = sharedOrg.memberEmails.filter((e) => e.toLowerCase() !== cleanEmail);
      try {
        await updateDoc(doc(db, 'orgs', sharedOrg.orgId), {
          ...(sharedOrg.ownerUid === user.uid ? { name: sharedOrg.name } : {}),
          memberEmails: nextEmails,
          updatedAt: serverTimestamp(),
        });
        if (targetMember?.uid) {
          try {
            await deleteDoc(doc(db, 'orgs', sharedOrg.orgId, 'members', targetMember.uid));
          } catch (delErr) {
            if (!isFirestoreUnavailableError(delErr)) {
              console.warn('Member doc cleanup notice:', delErr);
            }
          }
        }
        setSharedOrg((prev) => (prev ? { ...prev, memberEmails: nextEmails } : null));
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `orgs/${sharedOrg.orgId}`);
        }
      }
    },
    [sharedMembers, sharedOrg, user]
  );

  const updateSharedOrgMemberRole = useCallback(
    async (memberUid: string, nextRole: 'admin' | 'staff') => {
      if (!user || !sharedOrg || sharedOrg.ownerUid !== user.uid) {
        throw new Error('Hanya Pemilik utama boleh melantik atau menukar peranan Admin.');
      }
      if (memberUid === sharedOrg.ownerUid) return;
      try {
        await updateDoc(doc(db, 'orgs', sharedOrg.orgId, 'members', memberUid), {
          role: nextRole,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `orgs/${sharedOrg.orgId}/members/${memberUid}`);
        }
      }
    },
    [sharedOrg, user]
  );

  const createSharedChatGroup = useCallback(
    async (group: Omit<OpsWorkChatGroup, 'id' | 'createdAt'> & { id?: string }): Promise<OpsWorkChatGroup | null> => {
      if (!user || !sharedOrg?.orgId) return null;
      const groupId = (group.id || makeDocId('grp')).replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 100);
      const cleanMembers = Array.from(
        new Set((group.memberStaffCodes || []).map((c) => clampStr(c.toUpperCase(), 30)).filter(Boolean))
      ).slice(0, 50);
      try {
        await setDoc(doc(db, 'orgs', sharedOrg.orgId, 'chatGroups', groupId), {
          orgId: sharedOrg.orgId,
          name: clampStr(group.name || 'Grup Kerja', 80),
          description: clampStr(group.description || '', 200),
          autoScope: group.autoScope,
          divisionId: clampStr(group.divisionId || '', 100),
          divisionName: clampStr(group.divisionName || '', 120),
          industryId: clampStr(group.industryId || '', 60),
          memberStaffCodes: cleanMembers,
          createdByUid: user.uid,
          createdByName: clampStr(group.createdByName || user.displayName || 'Staf', 100),
          createdByStaffCode: clampStr(group.createdByStaffCode || '', 30),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          ...group,
          id: groupId,
          memberStaffCodes: cleanMembers,
          createdAt: new Date().toISOString(),
        };
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.CREATE, `orgs/${sharedOrg.orgId}/chatGroups/${groupId}`);
        }
        return null;
      }
    },
    [sharedOrg?.orgId, user]
  );

  const updateSharedChatGroupMembers = useCallback(
    async (groupId: string, memberStaffCodes: string[]) => {
      if (!user || !sharedOrg?.orgId) return;
      const cleanMembers = Array.from(
        new Set(memberStaffCodes.map((c) => clampStr(c.toUpperCase(), 30)).filter(Boolean))
      ).slice(0, 50);
      try {
        await updateDoc(doc(db, 'orgs', sharedOrg.orgId, 'chatGroups', groupId), {
          memberStaffCodes: cleanMembers,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `orgs/${sharedOrg.orgId}/chatGroups/${groupId}`);
        }
      }
    },
    [sharedOrg?.orgId, user]
  );

  const deleteSharedChatGroup = useCallback(
    async (groupId: string) => {
      if (!user || !sharedOrg?.orgId) return;
      try {
        await deleteDoc(doc(db, 'orgs', sharedOrg.orgId, 'chatGroups', groupId));
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.DELETE, `orgs/${sharedOrg.orgId}/chatGroups/${groupId}`);
        }
      }
    },
    [sharedOrg?.orgId, user]
  );

  const sendSharedChatMessage = useCallback(
    async (msg: Omit<OpsWorkChatMessage, 'id' | 'createdAt'> & { id?: string }): Promise<OpsWorkChatMessage | null> => {
      if (!user || !sharedOrg?.orgId) return null;
      const msgId = (msg.id || makeDocId('msg')).replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 100);
      const cleanText = clampStr(msg.text || '', 2000);
      if (!cleanText) return null;
      try {
        await setDoc(doc(db, 'orgs', sharedOrg.orgId, 'chatMessages', msgId), {
          orgId: sharedOrg.orgId,
          groupId: clampStr(msg.groupId || 'grp-all', 100),
          divisionId: clampStr(msg.divisionId || '', 100),
          divisionName: clampStr(msg.divisionName || '', 120),
          industryId: clampStr(msg.industryId || '', 60),
          senderUid: user.uid,
          senderStaffCode: clampStr(msg.senderStaffCode || '', 30),
          senderName: clampStr(msg.senderName || 'Staf', 100),
          senderRole: clampStr(msg.senderRole || 'Operasi', 80),
          channel: msg.channel,
          text: cleanText,
          refTag: clampStr(msg.refTag || '', 80),
          escalatedToOwner: Boolean(msg.escalatedToOwner),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          ...msg,
          id: msgId,
          text: cleanText,
          createdAt: new Date().toISOString(),
        };
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.CREATE, `orgs/${sharedOrg.orgId}/chatMessages/${msgId}`);
        }
        return null;
      }
    },
    [sharedOrg?.orgId, user]
  );

  const escalateSharedChatMessage = useCallback(
    async (messageId: string) => {
      if (!user || !sharedOrg?.orgId) return;
      try {
        await updateDoc(doc(db, 'orgs', sharedOrg.orgId, 'chatMessages', messageId), {
          escalatedToOwner: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('escalateSharedChatMessage failed:', error);
        }
      }
    },
    [sharedOrg?.orgId, user]
  );

  const deleteSharedChatMessage = useCallback(
    async (messageId: string) => {
      if (!user || !sharedOrg?.orgId) return;
      try {
        await deleteDoc(doc(db, 'orgs', sharedOrg.orgId, 'chatMessages', messageId));
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.DELETE, `orgs/${sharedOrg.orgId}/chatMessages/${messageId}`);
        }
      }
    },
    [sharedOrg?.orgId, user]
  );

  const publishSharedOrgEvent = useCallback(
    async (input: {
      unitId: string;
      eventType: SharedOrgEventItem['eventType'];
      refNo: string;
      summary: string;
      amount: number;
      status: string;
      customerName?: string;
      plateOrRef?: string;
      workerNames?: string[];
      paymentSummary?: string;
      createdByName?: string;
    }) => {
      if (!user || !sharedOrg?.orgId) return;
      const eventId = makeDocId('evt');
      const unitClean = clampStr(input.unitId || activeWorkspaceId || 'default', 100);
      try {
        await setDoc(doc(db, 'orgs', sharedOrg.orgId, 'events', eventId), {
          orgId: sharedOrg.orgId,
          unitId: unitClean,
          createdByUid: user.uid,
          createdByName: clampStr(input.createdByName || user.displayName || user.email || 'Staf', 100),
          eventType: input.eventType,
          refNo: clampStr(input.refNo || eventId, 80),
          summary: clampStr(input.summary || 'Aktiviti operasi', 500),
          amount: Math.max(0, Math.min(10000000, Number(input.amount) || 0)),
          status: clampStr(input.status || 'Active', 60),
          customerName: clampStr(input.customerName || '', 120),
          plateOrRef: clampStr(input.plateOrRef || '', 60),
          workerNames: (input.workerNames || []).map((w) => clampStr(w, 80)).filter(Boolean).slice(0, 2),
          paymentSummary: clampStr(input.paymentSummary || '', 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('publishSharedOrgEvent failed:', error);
        }
      }
    },
    [activeWorkspaceId, sharedOrg?.orgId, user]
  );

  const allocateUniqueReceiptNo = useCallback(
    async (unitId: string, prefix = 'RES'): Promise<string> => {
      const dateKey = new Date().toISOString().slice(0, 10);
      const compactDate = dateKey.replace(/-/g, '').slice(2); // YYMMDD
      const devTag = Math.random().toString(36).slice(2, 5).toUpperCase();
      const unitClean = (unitId || activeWorkspaceId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 50);

      if (user && sharedOrg?.orgId) {
        const counterId = `${unitClean}_${dateKey}`.slice(0, 100);
        const counterRef = doc(db, 'orgs', sharedOrg.orgId, 'counters', counterId);
        try {
          const nextSeq = await runTransaction(db, async (tx) => {
            const snap = await tx.get(counterRef);
            if (!snap.exists()) {
              tx.set(counterRef, {
                orgId: sharedOrg.orgId,
                unitId: unitClean,
                dateKey,
                seq: 1,
                updatedAt: serverTimestamp(),
              });
              return 1;
            }
            const curSeq = Number(snap.data().seq || 0);
            const updatedSeq = curSeq + 1;
            tx.update(counterRef, {
              seq: updatedSeq,
              updatedAt: serverTimestamp(),
            });
            return updatedSeq;
          });
          return `${prefix}-${compactDate}-${String(nextSeq).padStart(4, '0')}`;
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            console.warn('Counter transaction fallback used:', error);
          }
        }
      }
      const timeSuffix = String(Date.now()).slice(-4);
      return `${prefix}-${compactDate}-${timeSuffix}-${devTag}`;
    },
    [activeWorkspaceId, sharedOrg?.orgId, user]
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

  const mergedDiscussionRooms = useMemo<DiscussionRoom[]>(() => {
    const byId = new Map<string, DiscussionRoom>();
    discussionRooms.forEach((r) => byId.set(r.id, r));
    sharedAiRooms.forEach((r) => {
      const existing = byId.get(r.id);
      if (!existing) {
        byId.set(r.id, r);
      } else {
        byId.set(r.id, {
          ...existing,
          ...r,
          invitedStaffCodes:
            r.invitedStaffCodes && r.invitedStaffCodes.length > 0
              ? r.invitedStaffCodes
              : existing.invitedStaffCodes || [],
          sharedOrgId: r.sharedOrgId || existing.sharedOrgId,
        });
      }
    });
    return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [discussionRooms, sharedAiRooms]);

  const loggedInStaff = useMemo<OpsStaffMember | null>(() => {
    if (!loggedInStaffId) return null;
    const activeWs = workspacesById[activeWorkspaceId] || businessOS;
    const found = (activeWs.staff || []).find((s) => s.id === loggedInStaffId);
    if (!found || found.employmentStatus === 'Resigned') return null;
    return found;
  }, [activeWorkspaceId, businessOS, loggedInStaffId, workspacesById]);

  const requiresPortalLogin = useMemo(() => {
    const isStaffAccount = sharedOrg?.role === 'staff';
    if (!isStaffAccount && portalMode === 'none') return false;
    return !loggedInStaff && !bossPortalBypass;
  }, [bossPortalBypass, loggedInStaff, portalMode, sharedOrg?.role]);

  const isOwnerSession = useMemo(() => {
    if (loggedInStaff) return false;
    if (sharedOrg?.role === 'staff') return false;
    return portalMode === 'none' || bossPortalBypass;
  }, [bossPortalBypass, loggedInStaff, portalMode, sharedOrg?.role]);

  const signInStaffByCredentials = useCallback(
    async (
      staffCodeInput: string,
      pinInput: string,
      targetWorkspaceId?: string
    ): Promise<{ ok: boolean; error?: string; staff?: OpsStaffMember }> => {
      const cleanCode = staffCodeInput.trim().toUpperCase();
      const cleanPin = pinInput.trim();
      if (!cleanCode) {
        return { ok: false, error: 'Sila masukkan ID Staf anda.' };
      }

      const targetWsId = (targetWorkspaceId || activeWorkspaceId || 'default').trim();
      if (targetWsId && targetWsId !== activeWorkspaceId) {
        await switchBusinessWorkspace(targetWsId);
      }
      const targetState = workspacesById[targetWsId] || businessOS;
      const found = (targetState.staff || []).find(
        (s) => (s.staffCode || '').trim().toUpperCase() === cleanCode
      );
      if (!found) {
        return {
          ok: false,
          error: `ID Staf "${cleanCode}" tidak dijumpai dalam kedai/divisyen ${targetState.businessName}.`,
        };
      }
      if (found.employmentStatus === 'Resigned') {
        return {
          ok: false,
          error: 'Akaun staf ini telah ditamatkan perkhidmatan dan tidak boleh log masuk.',
        };
      }
      const expectedPin = (found.pinCode || '').trim();
      if (!expectedPin || expectedPin !== cleanPin) {
        return {
          ok: false,
          error: 'Kata laluan / PIN staf tidak sepadan. Sila semak dan cuba semula.',
        };
      }

      setLoggedInStaffId(found.id);
      setBossPortalBypass(false);
      return { ok: true, staff: found };
    },
    [activeWorkspaceId, businessOS, switchBusinessWorkspace, workspacesById]
  );

  const unlockBossPortal = useCallback(
    (pinInput: string): { ok: boolean; error?: string } => {
      if (sharedOrg?.role === 'staff') {
        return {
          ok: false,
          error: 'Akaun staf tidak dibenarkan membuka mod Pemilik/HQ.',
        };
      }
      const cleanPin = pinInput.trim();
      const unitPin = (businessOS.adminPin || '').trim();
      const hqPin = (workspacesById.default?.adminPin || '').trim();
      const hasConfiguredPin = Boolean(unitPin || hqPin);
      const valid = hasConfiguredPin
        ? Boolean((unitPin && cleanPin === unitPin) || (hqPin && cleanPin === hqPin))
        : cleanPin === '' || cleanPin === '8888';
      if (!valid) {
        return { ok: false, error: 'PIN Pemilik / Bos salah.' };
      }
      setBossPortalBypass(true);
      setLoggedInStaffId(null);
      return { ok: true };
    },
    [businessOS.adminPin, sharedOrg?.role, workspacesById.default?.adminPin]
  );

  const signOutStaffSession = useCallback(() => {
    setLoggedInStaffId(null);
    setBossPortalBypass(false);
  }, []);

  const enterPortalMode = useCallback(
    async (mode: 'general' | 'industry' | 'unit', scopeId?: string) => {
      setLoggedInStaffId(null);
      setBossPortalBypass(false);
      if (mode === 'unit' && scopeId) {
        setStandaloneUnitId(scopeId);
        setIndustryScopeId(null);
        setPortalMode('unit');
        await switchBusinessWorkspace(scopeId);
      } else if (mode === 'industry' && scopeId) {
        setStandaloneUnitId(null);
        setIndustryScopeId(scopeId);
        setPortalMode('industry');
      } else {
        setStandaloneUnitId(null);
        setIndustryScopeId(null);
        setPortalMode('general');
      }
    },
    [switchBusinessWorkspace]
  );

  const exitPortalToHQ = useCallback(async () => {
    if (sharedOrg?.role === 'staff') return;
    setLoggedInStaffId(null);
    setBossPortalBypass(false);
    setStandaloneUnitId(null);
    setIndustryScopeId(null);
    setPortalMode('none');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('unit');
      url.searchParams.delete('industry');
      url.searchParams.delete('portal');
      url.searchParams.delete('staff');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore URL cleanup error
    }
    if (workspacesById.default) {
      await switchBusinessWorkspace('default');
    }
  }, [sharedOrg?.role, switchBusinessWorkspace, workspacesById.default]);

  const allAgents = useMemo(() => [...customAgents, ...BUILT_IN_AGENTS], [customAgents]);

  const value = useMemo<AgencyContextValue>(
    () => ({
      user,
      authReady,
      authLoading,
      authError,
      clearAuthError,
      cloudLoading,
      workspaceToken,
      allAgents,
      customAgents,
      pinnedAgentIds,
      savedRuns,
      discussionRooms: mergedDiscussionRooms,
      roomMessagesByRoom,
      businessOS,
      workspaces,
      workspacesById,
      activeWorkspaceId,
      standaloneUnitId,
      setStandaloneUnitId,
      portalMode,
      industryScopeId,
      loggedInStaffId,
      loggedInStaff,
      bossPortalBypass,
      isOwnerSession,
      requiresPortalLogin,
      signInStaffByCredentials,
      unlockBossPortal,
      signOutStaffSession,
      enterPortalMode,
      exitPortalToHQ,
      language,
      setLanguage,
      signInWithGoogle,
      signInWithGoogleRedirect,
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
      sharedOrg,
      sharedMembers,
      sharedEvents,
      sharedChatGroups,
      sharedChatMessages,
      createSharedOrg,
      inviteSharedOrgEmail,
      removeSharedOrgEmail,
      updateSharedOrgMemberRole,
      createSharedChatGroup,
      updateSharedChatGroupMembers,
      deleteSharedChatGroup,
      sendSharedChatMessage,
      escalateSharedChatMessage,
      deleteSharedChatMessage,
      publishSharedOrgEvent,
      allocateUniqueReceiptNo,
    }),
    [
      user,
      authReady,
      authLoading,
      authError,
      clearAuthError,
      cloudLoading,
      workspaceToken,
      allAgents,
      customAgents,
      pinnedAgentIds,
      savedRuns,
      mergedDiscussionRooms,
      roomMessagesByRoom,
      businessOS,
      workspaces,
      workspacesById,
      activeWorkspaceId,
      standaloneUnitId,
      setStandaloneUnitId,
      portalMode,
      industryScopeId,
      loggedInStaffId,
      loggedInStaff,
      bossPortalBypass,
      isOwnerSession,
      requiresPortalLogin,
      signInStaffByCredentials,
      unlockBossPortal,
      signOutStaffSession,
      enterPortalMode,
      exitPortalToHQ,
      language,
      setLanguage,
      signInWithGoogle,
      signInWithGoogleRedirect,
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
      sharedOrg,
      sharedMembers,
      sharedEvents,
      sharedChatGroups,
      sharedChatMessages,
      createSharedOrg,
      inviteSharedOrgEmail,
      removeSharedOrgEmail,
      updateSharedOrgMemberRole,
      createSharedChatGroup,
      updateSharedChatGroupMembers,
      deleteSharedChatGroup,
      sendSharedChatMessage,
      escalateSharedChatMessage,
      deleteSharedChatMessage,
      publishSharedOrgEvent,
      allocateUniqueReceiptNo,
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
