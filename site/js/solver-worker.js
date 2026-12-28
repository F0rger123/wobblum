import { solve } from './engine.js';
onmessage = ({ data }) => {
  // Shortest answer if it is cheap, otherwise any good answer.
  let r = solve(data.level, data.state, { limit: 15000 });
  if (r.status === 'unknown') r = solve(data.level, data.state, { limit: 60000, weight: 3 });
  postMessage({ id: data.id, status: r.status, move: r.moves[0], left: r.moves.length });
};
