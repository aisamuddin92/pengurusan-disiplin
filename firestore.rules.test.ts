// Security rules verification test specification for the Dirty Dozen payloads.
// Evaluates expected PERMISSION_DENIED outcomes against firestore.rules.

export interface DirtyDozenCase {
  id: string;
  title: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const dirtyDozenSecurityCases: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    title: 'Identity Spoofing on Student Create',
    collection: 'students',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'request.resource.data.ownerId == request.auth.uid rejects forged ownerId.',
  },
  {
    id: 'DD-02',
    title: 'Shadow Field Injection on Student Create',
    collection: 'students',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'data.keys().hasOnly(...) rejects unknown ghost fields such as isAdmin.',
  },
  {
    id: 'DD-03',
    title: 'Unverified Email Spoof on Bootstrap Admin Access',
    collection: 'schoolSettings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isBootstrapAdmin() mandates request.auth.token.email_verified == true before checking admin email.',
  },
  {
    id: 'DD-04',
    title: 'Orphaned Discipline Case Create',
    collection: 'disciplineCases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'existsAfter(/databases/$(database)/documents/students/$(incoming().studentDocId)) rejects missing student reference.',
  },
  {
    id: 'DD-05',
    title: 'Cross-School Student Reference in Case Create',
    collection: 'disciplineCases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'getAfter(...).data.schoolId == request.resource.data.schoolId blocks linking a student from another school.',
  },
  {
    id: 'DD-06',
    title: 'Role Self-Escalation or School Hopping on UserProfile',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'role == resource.data.role and immutable schoolId block self-promotion or switching schools.',
  },
  {
    id: 'DD-07',
    title: 'PII Cross-User Read on Users',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'request.auth.uid == userId || isAdmin() prevents reading another user profile.',
  },
  {
    id: 'DD-08',
    title: 'Blanket List Query Scraping on Students',
    collection: 'students',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list checks resource.data.ownerId == request.auth.uid || isSameSchoolStaff(resource.data.schoolId).',
  },
  {
    id: 'DD-09',
    title: 'ID Poisoning & Payload Exhaustion',
    collection: 'students',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() and .size() bounds reject oversized IDs and strings.',
  },
  {
    id: 'DD-10',
    title: 'Client Timestamp Forgery',
    collection: 'disciplineCases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time && updatedAt == request.time reject forged client clocks.',
  },
  {
    id: 'DD-11',
    title: 'Terminal State Bypass on Resolved Case',
    collection: 'disciplineCases',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'resource.data.status != "Selesai" locks completed cases for non-admins.',
  },
  {
    id: 'DD-12',
    title: 'Immutable Field Tampering on Case Update',
    collection: 'disciplineCases',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'ownerId, schoolId, studentDocId, caseNumber, and createdAt are locked equal to existing values.',
  },
];
