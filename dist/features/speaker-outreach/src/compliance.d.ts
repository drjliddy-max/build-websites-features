export interface ComplianceConfig {
    /** Absolute base URL that serves the one-click unsubscribe endpoint. */
    unsubscribeBaseUrl: string;
    /** Path on that base URL (default /unsubscribe). */
    unsubscribePath?: string;
    /** Reply/opt-out mailbox for the mailto: unsubscribe fallback. */
    unsubscribeMailto: string;
    /** Real physical postal address, required in the visible footer. */
    postalAddress: string;
    /** Sender/brand name shown in the footer. */
    senderName: string;
}
/** RFC 8058 one-click unsubscribe headers, derived per recipient at send time. */
export declare function buildComplianceHeaders(recipient: string, config: ComplianceConfig): Record<string, string>;
/** Visible CAN-SPAM footer (physical address + opt-out). Appended to the body. */
export declare function buildComplianceFooter(recipient: string, config: ComplianceConfig): {
    html: string;
    text: string;
};
