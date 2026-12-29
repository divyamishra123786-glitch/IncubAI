/**
 * Minimum-Cost Maximum-Flow solver (Successive Shortest Augmenting Paths with SPFA)
 * for assigning startups to mentors with capacity constraints.
 */

function computeFitScore(startupNeeds = [], mentorSkills = [], remainingCap = 0, totalCap = 1) {
  const needs = startupNeeds.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
  const skills = new Set(mentorSkills.map((s) => String(s).trim().toLowerCase()).filter(Boolean));

  let skillOverlapRatio = 0.5;
  if (needs.length > 0) {
    let matches = 0;
    for (const n of needs) {
      if (skills.has(n)) matches += 1;
    }
    skillOverlapRatio = matches / needs.length;
  }

  const skillPoints = skillOverlapRatio * 70;
  const availPoints = (Math.max(0, remainingCap) / Math.max(1, totalCap)) * 30;
  const fitScore = Math.round(Math.min(100, Math.max(0, skillPoints + availPoints)));
  return fitScore;
}

/**
 * Solves mentor assignment via Min-Cost Max-Flow.
 *
 * @param {{
 *   startups: Array<{ id: string, needs?: string[] }>,
 *   mentors: Array<{ id: string, skills?: string[], capacityStartups?: number, currentLoad?: number }>
 * }} params
 */
function solveMentorAssignment({ startups, mentors }) {
  const S = startups.length;
  const M = mentors.length;

  if (S === 0) {
    return { assignments: [], unassigned: [], totalFitScore: 0, totalCost: 0 };
  }
  if (M === 0) {
    return {
      assignments: [],
      unassigned: startups.map((st) => ({
        startupId: String(st.id),
        reason: 'No mentors available in incubator',
      })),
      totalFitScore: 0,
      totalCost: 0,
    };
  }

  const SOURCE = 0;
  const SINK = S + M + 1;
  const numNodes = SINK + 1;
  const adj = Array.from({ length: numNodes }, () => []);

  function addEdge(u, v, cap, cost) {
    const fwd = { to: v, rev: adj[v].length, cap, cost, flow: 0 };
    const bwd = { to: u, rev: adj[u].length, cap: 0, cost: -cost, flow: 0 };
    adj[u].push(fwd);
    adj[v].push(bwd);
    return fwd;
  }

  for (let i = 0; i < S; i += 1) {
    addEdge(SOURCE, 1 + i, 1, 0);
  }

  const mentorRemaining = mentors.map((m) =>
    Math.max(0, (Number(m.capacityStartups) || 0) - (Number(m.currentLoad) || 0))
  );

  for (let j = 0; j < M; j += 1) {
    if (mentorRemaining[j] > 0) {
      addEdge(1 + S + j, SINK, mentorRemaining[j], 0);
    }
  }

  const matchEdges = [];
  for (let i = 0; i < S; i += 1) {
    for (let j = 0; j < M; j += 1) {
      if (mentorRemaining[j] <= 0) continue;
      const fit = computeFitScore(
        startups[i].needs,
        mentors[j].skills,
        mentorRemaining[j],
        mentors[j].capacityStartups || 1
      );
      const cost = 100 - fit;
      const edge = addEdge(1 + i, 1 + S + j, 1, cost);
      matchEdges.push({ i, j, fit, cost, edge });
    }
  }

  // SPFA-based Successive Shortest Paths
  const INF = 1e15;
  while (true) {
    const dist = new Array(numNodes).fill(INF);
    const parentNode = new Array(numNodes).fill(-1);
    const parentEdge = new Array(numNodes).fill(-1);
    const inQueue = new Array(numNodes).fill(false);

    const queue = [SOURCE];
    dist[SOURCE] = 0;
    inQueue[SOURCE] = true;

    for (let head = 0; head < queue.length; head += 1) {
      const u = queue[head];
      inQueue[u] = false;

      for (let idx = 0; idx < adj[u].length; idx += 1) {
        const e = adj[u][idx];
        if (e.cap - e.flow > 0 && dist[u] + e.cost < dist[e.to]) {
          dist[e.to] = dist[u] + e.cost;
          parentNode[e.to] = u;
          parentEdge[e.to] = idx;
          if (!inQueue[e.to]) {
            queue.push(e.to);
            inQueue[e.to] = true;
          }
        }
      }
    }

    if (dist[SINK] === INF) break;

    let push = INF;
    for (let v = SINK; v !== SOURCE; v = parentNode[v]) {
      const u = parentNode[v];
      const e = adj[u][parentEdge[v]];
      push = Math.min(push, e.cap - e.flow);
    }

    for (let v = SINK; v !== SOURCE; v = parentNode[v]) {
      const u = parentNode[v];
      const e = adj[u][parentEdge[v]];
      e.flow += push;
      adj[v][e.rev].flow -= push;
    }
  }

  const assignedSet = new Set();
  const assignments = [];
  let totalFitScore = 0;
  let totalCost = 0;

  for (const m of matchEdges) {
    if (m.edge.flow === 1) {
      assignedSet.add(m.i);
      totalFitScore += m.fit;
      totalCost += m.cost;
      assignments.push({
        startupId: String(startups[m.i].id),
        mentorId: String(mentors[m.j].id),
        fitScore: m.fit,
        cost: m.cost,
      });
    }
  }

  const totalCap = mentorRemaining.reduce((a, b) => a + b, 0);
  const unassigned = [];
  for (let i = 0; i < S; i += 1) {
    if (!assignedSet.has(i)) {
      unassigned.push({
        startupId: String(startups[i].id),
        reason:
          totalCap === 0
            ? 'No mentor capacity available'
            : 'All mentor slots filled by higher-fit startups',
      });
    }
  }

  return {
    assignments,
    unassigned,
    totalFitScore,
    totalCost,
  };
}

module.exports = {
  solveMentorAssignment,
  computeFitScore,
};
