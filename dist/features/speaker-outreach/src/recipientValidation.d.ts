export interface EmailAddressAssessment {
    normalized: string;
    valid: boolean;
    reason?: string;
}
export declare function normalizeEmailAddressCandidate(raw: string | null | undefined): string;
export declare function assessEmailAddressCandidate(raw: string | null | undefined): EmailAddressAssessment;
export declare function isValidBusinessEmailCandidate(raw: string | null | undefined): boolean;
export declare function normalizeLeadDomain(raw: string | null | undefined): string;
/**
 * Layer 3: domain-affinity validation. Accept when the email domain belongs
 * to the lead (exact/subdomain), is a freemail provider, or is a personal
 * (non-role) address on a foreign corporate domain. Reject a role mailbox on
 * a domain the lead does not own (structural vendor/agency contamination).
 */
export declare function assessEmailAddressCandidateForLead(raw: string | null | undefined, leadDomainOrUrl: string | null | undefined): EmailAddressAssessment;
