// ----------------------------------------------------------------------
// Relation entre un test (assessment) et un institut : propriétaire (OWNER) ou acheteur (BUYER)

export function matchesInstitute(ownership, instituteId) {
  const inst = ownership?.institute;
  if (!instituteId || !inst) return false;
  if (typeof inst === 'string') return inst === `/api/institutes/${instituteId}`;
  if (inst.id === instituteId) return true;
  const iri = inst['@id'] || '';
  return iri === `/api/institutes/${instituteId}` || iri.endsWith(`/${instituteId}`);
}

/** L'institut est-il propriétaire du test ? (seul le propriétaire peut le modifier) */
export function isAssessmentOwner(assessment, instituteId) {
  return (assessment?.ownerships || []).some(
    (o) => o.ownershipType === 'OWNER' && matchesInstitute(o, instituteId)
  );
}
