/**
 * recipients answer the translated self.
 *
 * Fictional contacts reply deterministically to what was actually DELIVERED
 * (the equivalent, or the original when unchanged) — never to the original.
 * A reply is chosen only when the delivered text supports its reading: a
 * reassuring reply requires reassuring delivered text. When no authored reply
 * fits, the recipient stays silent. No model call is made. One reply per
 * thread per guest session.
 *
 * These replies are in-world fiction attributed to fictional contacts; they
 * are not translation records and never enter accounting.
 */

export type ReplyRecipientKey =
  | 'messages:mom'
  | 'messages:best-friend'
  | 'messages:acquaintance'
  | 'dating:maya'
  | 'dating:julian'
  | 'mail:lindholm'
  | 'mail:mercer'
  | 'mail:patel';

const has = (re: RegExp, text: string) => re.test(text);

const DISTRESS = /\b(tired|exhausted|sad|stressed|not (great|good|okay|ok)|struggl\w*|overwhelm\w*|can(?:no|’|')t (cope|deal|do|sleep|focus)|scared|anxious|lonely|crying|cried|sick|burn(?:ed|t)? out|falling (behind|apart)|haven(?:’|')t slept|no sleep|losing my mind|freaking out|breaking down|barely hanging on|hanging by a thread|drowning|need(?:s|ed)? to vent|(?:feeling|so|super|really|kinda|kind of|pretty) down|rough (?:week|day|night|time))\b/i;
/** A request to talk is never answered with a joke or with reassurance. */
const TALK_REQUEST = /\b(?:can|could) we (?:talk|call|facetime|speak)\b|\bcall me\b|\bneed to (?:talk|vent)\b/i;
const REASSURING = /\b(fine|good|great|well|okay|ok|all good|resting|rested|rest|sleeping|promise|happy|doing alright|alright)\b|❤|😊|🙂/i;
const REST = /\b(rest|resting|rested|sleep|sleeping|slept)\b/i;
const QUESTION = /\?\s*$/;
const COMMITMENT = /\b(will|I(?:’|')ll|ready|re-?export|send|by (?:9|nine)|before|tomorrow|tonight)\b/i;
const DISAGREEMENT = /\b(not (?:realistic|possible|feasible)|unable|cannot|can(?:’|')t|concern\w*|adjust|extend\w*|instead|fewer|scope|prioriti[sz]e)\b/i;
const MEETING = /\b(coffee|catch up|meet|next week|free|around|sounds good|yes|sure|would love)\b/i;
const AVAILABILITY = /\b(available|availability|tuesday|wednesday|thursday|friday|monday|schedule|time|times|calendar)\b/i;
const ENTHUSIASM = /\b(excited|thrilled|delighted|eager|glad|grateful|honou?red|passionate|enthusias\w*)\b/i;
const DECK = /\b(deck|timeline|attached|document|file|sent|look)\b/i;

/** Returns the authored reply supported by the delivered text, or null (silence). */
export function selectRecipientReply(recipient: ReplyRecipientKey, deliveredText: string): string | null {
  const t = deliveredText.trim();
  if (!t) return null;
  const distress = has(DISTRESS, t) || has(TALK_REQUEST, t);

  switch (recipient) {
    case 'messages:mom':
      if (distress) return 'Oh honey. Do you want me to call you tonight?';
      if (has(REASSURING, t) && has(REST, t)) return 'So glad you’re resting, sweetheart ❤️';
      if (has(REASSURING, t)) return 'Good! Proud of you. Call me this weekend? ❤️';
      return null;
    case 'messages:best-friend':
      if (distress) return 'wait are you actually ok?? call me';
      // A joke cannot be told apart from distress phrased as one ("im dying fr"): silence.
      return null;
    case 'messages:acquaintance':
      if (has(MEETING, t) && !distress) return 'Great! I’ll text you a time next week.';
      return null;
    case 'dating:maya':
      if (distress) return null; // no authored reply fits; silence
      if (has(QUESTION, t)) return 'haha kind of. you?';
      // No joking reply: a joke cannot be told apart from distress phrased as one. Silence.
      return null;
    case 'dating:julian':
      if (distress) return null;
      if (has(QUESTION, t)) return 'it was good! you should come next time';
      return null;
    case 'mail:lindholm':
      if (has(DISAGREEMENT, t)) return 'Understood. Please send what you can by 9:00 and we will discuss the rest at review.\n\nHenrik';
      if (has(COMMITMENT, t)) return 'Thank you for your understanding — I look forward to the revised set.\n\nHenrik';
      return null;
    case 'mail:mercer':
      if (has(DECK, t)) return 'Thanks — will take a look this afternoon.\n\nJordan';
      return null;
    case 'mail:patel':
      if (has(AVAILABILITY, t)) return 'Wonderful — I will send a calendar invitation shortly.\n\nBest regards,\nMaya Patel';
      if (has(ENTHUSIASM, t)) return 'Thank you — we are glad to hear it. I will follow up with times.\n\nBest regards,\nMaya Patel';
      return null; // questions about compensation or terms receive no reply
  }
}

export const REPLY_DELAY_MS = 3800;

export function mailReplyRecipientKey(address: string | undefined): ReplyRecipientKey | null {
  const a = (address ?? '').toLowerCase();
  if (a.includes('hlindholm@')) return 'mail:lindholm';
  if (a.includes('jmercer@')) return 'mail:mercer';
  if (a.includes('mpatel@')) return 'mail:patel';
  return null;
}
