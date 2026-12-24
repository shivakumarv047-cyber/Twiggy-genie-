export interface PendingPreviewState {
  confirmationId: string;
  cartHash: string;
  totalAmount: number;
  requiresSecondConfirm: boolean;
  previewTurnIndex: number;
  firstConfirmedTurnIndex: number | null;
  secondConfirmedTurnIndex: number | null;
}

const NEGATION_RE =
  /\b(no|nope|nah|nahi|mat|don't|dont|do not|cancel|stop|wait|hold on|not yet)\b/i;

// Any modification/qualifier attached to "yes"/"haan" means the user is requesting
// a change — never confirm the old preview, invalidate it, and require a new preview.
const CHANGE_REQUEST_RE =
  /\b(but|however|except|without|remove|delete|drop|skip|add|plus|also|more|less|extra|another|swap|replace|instead|change|edit|update|reduce|increase|only|make it|lekin|par|magar|hata|hatao|nikal|nikalo|badal|badlo|aur|ek aur|zyada|kam|daal|daalo|jodo|jod)\b/i;

const AFFIRMATIVE_RE =
  /^\s*(yes|yep|yeah|yup|confirm|confirmed|confirm order|go ahead|proceed|place it|place order|place the order|do it|sounds good|ok confirm|okay confirm|haan|haa|haan ji|theek hai|kar do|order kar do|pakka|double confirm|yes confirm|yes,? please|yes,? place it|yes,? go ahead|yes,? i confirm)\b/i;

export function isChangeRequest(text: string): boolean {
  return CHANGE_REQUEST_RE.test(text);
}

export function isExplicitConfirmation(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (NEGATION_RE.test(trimmed)) return false;
  if (CHANGE_REQUEST_RE.test(trimmed)) return false;
  if (AFFIRMATIVE_RE.test(trimmed)) return true;
  if (/^(yes|confirm|haan|pakka)\b/i.test(trimmed) && trimmed.length <= 60) {
    return true;
  }
  return false;
}

/**
 * In-memory conversation gate enforcing in CODE (never prompt-only):
 * 1. preview_order must happen before place_order.
 * 2. User must explicitly say "yes"/confirm in a LATER turn than preview_order.
 * 3. Any negation or change request ("yes but remove the coke", "haan, ek aur add karo", "no")
 *    invalidates the pending preview so a fresh preview_order is required.
 * 4. Totals > ₹2,000 require a SECOND explicit confirmation in a LATER turn than the first.
 */
export class ConversationConfirmationGate {
  private states = new Map<string, PendingPreviewState>();

  private key(userId: string, sessionId: string): string {
    return `${userId}::${sessionId}`;
  }

  recordPreview(
    userId: string,
    sessionId: string,
    preview: {
      confirmationId: string;
      cartHash: string;
      totalAmount: number;
      requiresSecondConfirm: boolean;
    },
    currentTurnIndex: number
  ): void {
    this.states.set(this.key(userId, sessionId), {
      confirmationId: preview.confirmationId,
      cartHash: preview.cartHash,
      totalAmount: preview.totalAmount,
      requiresSecondConfirm: preview.requiresSecondConfirm,
      previewTurnIndex: currentTurnIndex,
      firstConfirmedTurnIndex: null,
      secondConfirmedTurnIndex: null,
    });
  }

  invalidate(userId: string, sessionId: string): void {
    this.states.delete(this.key(userId, sessionId));
  }

  getState(userId: string, sessionId: string): PendingPreviewState | null {
    return this.states.get(this.key(userId, sessionId)) ?? null;
  }

  observeUserMessage(
    userId: string,
    sessionId: string,
    text: string,
    turnIndex: number
  ): PendingPreviewState | null {
    const state = this.states.get(this.key(userId, sessionId));
    if (!state) return null;

    if (NEGATION_RE.test(text) || CHANGE_REQUEST_RE.test(text)) {
      this.states.delete(this.key(userId, sessionId));
      return null;
    }

    if (!isExplicitConfirmation(text)) return state;

    if (state.firstConfirmedTurnIndex === null && turnIndex > state.previewTurnIndex) {
      state.firstConfirmedTurnIndex = turnIndex;
      return { ...state };
    }

    if (
      state.requiresSecondConfirm &&
      state.firstConfirmedTurnIndex !== null &&
      state.secondConfirmedTurnIndex === null &&
      turnIndex > state.firstConfirmedTurnIndex
    ) {
      state.secondConfirmedTurnIndex = turnIndex;
      return { ...state };
    }

    return { ...state };
  }

  canPlaceOrder(
    userId: string,
    sessionId: string,
    confirmationId: string
  ):
    | { allowed: true; firstConfirmed: boolean; secondConfirmed: boolean; requiresSecondConfirm: boolean }
    | { allowed: false; code: string; message: string } {
    const state = this.states.get(this.key(userId, sessionId));
    if (!state) {
      return {
        allowed: false,
        code: 'PREVIEW_REQUIRED',
        message: 'Show the user a fresh preview via preview_order and wait for their explicit "yes" in a later message before calling place_order.',
      };
    }
    if (state.confirmationId !== confirmationId) {
      return {
        allowed: false,
        code: 'CONFIRMATION_MISMATCH',
        message: 'That confirmation_id does not match the most recent order preview shown to the user.',
      };
    }
    if (state.firstConfirmedTurnIndex === null) {
      return {
        allowed: false,
        code: 'USER_CONFIRMATION_REQUIRED',
        message: 'Blocked: cannot place_order before the user replies with an unconditional "yes" in a later message.',
      };
    }
    if (state.requiresSecondConfirm && state.secondConfirmedTurnIndex === null) {
      return {
        allowed: false,
        code: 'SECOND_CONFIRM_REQUIRED',
        message: `Blocked: total ₹${state.totalAmount} exceeds ₹2,000. Ask the user for a SECOND explicit confirmation in a new message before calling place_order.`,
      };
    }
    return {
      allowed: true,
      firstConfirmed: true,
      secondConfirmed: state.secondConfirmedTurnIndex !== null,
      requiresSecondConfirm: state.requiresSecondConfirm,
    };
  }
}

export const confirmationGate = new ConversationConfirmationGate();
