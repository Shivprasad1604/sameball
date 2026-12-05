/**
 * Scores annotations against ground-truth labels. Shared by the unit tests,
 * `npm run eval:ai` and the Debug Drawer.
 */
export interface EvalLabel {
  id: string;
  anchorBallId: string | null;
  isSpoiler: boolean;
  claim: { truth: string } | null;
  toxic: boolean;
}
export interface EvalPrediction {
  id: string;
  anchorBallId: string | null;
  isSpoiler: boolean;
  claim: string | null;
  toxic: boolean;
}

export interface EvalReport {
  n: number;
  spoilerPrecision: number;
  spoilerRecall: number;
  /** Of messages labelled with an anchor, how many got the same ball. */
  anchorAccuracy: number;
  claimDetectionRate: number;
  claimFalsePositives: number;
  toxicRecall: number;
  missedSpoilers: string[];
}

const ratio = (a: number, b: number) => (b === 0 ? 1 : a / b);

export function evaluate(
  labels: readonly EvalLabel[],
  preds: readonly EvalPrediction[],
): EvalReport {
  const byId = new Map(preds.map((p) => [p.id, p]));
  let tp = 0,
    fp = 0,
    fn = 0,
    anchorHit = 0,
    anchorTotal = 0,
    claimHit = 0,
    claimTotal = 0,
    claimFp = 0,
    toxHit = 0,
    toxTotal = 0;
  const missedSpoilers: string[] = [];
  for (const l of labels) {
    const p = byId.get(l.id);
    if (!p) continue;
    if (l.isSpoiler && p.isSpoiler) tp++;
    else if (!l.isSpoiler && p.isSpoiler) fp++;
    else if (l.isSpoiler && !p.isSpoiler) {
      fn++;
      missedSpoilers.push(l.id);
    }
    if (l.anchorBallId) {
      anchorTotal++;
      if (p.anchorBallId === l.anchorBallId) anchorHit++;
    }
    if (l.claim) {
      claimTotal++;
      if (p.claim) claimHit++;
    } else if (p.claim) claimFp++;
    if (l.toxic) {
      toxTotal++;
      if (p.toxic) toxHit++;
    }
  }
  return {
    n: labels.length,
    spoilerPrecision: ratio(tp, tp + fp),
    spoilerRecall: ratio(tp, tp + fn),
    anchorAccuracy: ratio(anchorHit, anchorTotal),
    claimDetectionRate: ratio(claimHit, claimTotal),
    claimFalsePositives: claimFp,
    toxicRecall: ratio(toxHit, toxTotal),
    missedSpoilers,
  };
}
