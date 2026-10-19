/**
 * Payroll unlock: payroll files require the account password (POST /api/payrolls/unlock).
 * The server returns a token valid for a few minutes that is sent as X-Payroll-Unlock.
 * The token lives only in memory (never localStorage) and is shared by concurrent downloads,
 * so selecting several payrolls asks for the password once.
 */
type Prompt = () => Promise<string | null>;

let token: string | null = null;
let expiresAt = 0;
let pending: Promise<string | null> | null = null;
let prompt: Prompt | null = null;

/** Registered by <PayrollUnlockDialog />; resolves with a token or null if the user cancels. */
export const registerPayrollUnlockPrompt = (fn: Prompt | null) => { prompt = fn; };

export const setPayrollUnlock = (value: string, expiresInSeconds: number) => {
    token = value;
    // Small margin so a request never leaves with a token about to expire
    expiresAt = Date.now() + Math.max(0, expiresInSeconds - 15) * 1000;
};

export const clearPayrollUnlock = () => { token = null; expiresAt = 0; };

export const isPayrollFileUrl = (url: string) => /\/api\/files\/payrolls?\//.test(url);

/** Returns a valid unlock token, asking for the password if needed (null = cancelled). */
export const ensurePayrollUnlock = async (): Promise<string | null> => {
    if (token && Date.now() < expiresAt) return token;
    if (!prompt) throw new Error('Payroll unlock prompt is not mounted');
    if (!pending) {
        pending = prompt().finally(() => { pending = null; });
    }
    return pending;
};
