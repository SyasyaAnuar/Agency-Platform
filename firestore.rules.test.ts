// Security rules specification test cases corresponding to security_spec.md
export const DIRTY_DOZEN_PAYLOADS = [
  { name: 'unauthenticated_read', path: '/users/userA/discussionRooms/r1', auth: null },
  { name: 'unverified_email_create', path: '/users/userA', auth: { uid: 'userA', email_verified: false } },
  { name: 'cross_tenant_read', path: '/users/userA/discussionRooms/r1/messages/m1', auth: { uid: 'userB', email_verified: true } },
  { name: 'owner_id_spoof', path: '/users/userA/discussionRooms/r1', data: { ownerId: 'userB' } },
  { name: 'shadow_field_injection', path: '/users/userA', data: { isAdmin: true } },
  { name: 'orphaned_room_message', path: '/users/userA/discussionRooms/missingRoom/messages/m1', parentExists: false },
  { name: 'timestamp_forgery', path: '/users/userA/discussionRooms/r1/messages/m1', data: { createdAt: '2020-01-01T00:00:00Z' } },
  { name: 'immutable_field_tampering', path: '/users/userA/discussionRooms/r1', data: { ownerId: 'userB' } },
  { name: 'array_overflow', path: '/users/userA/discussionRooms/r1', data: { agentIdsCount: 7 } },
  { name: 'resource_poisoning', path: '/users/userA/discussionRooms/r1', data: { projectContextLength: 10000 } },
  { name: 'invalid_sender_type', path: '/users/userA/discussionRooms/r1/messages/m1', data: { senderType: 'system-admin' } },
  { name: 'blind_collection_list', path: '/users/userA/discussionRooms', auth: { uid: 'userB', email_verified: true } },
];
