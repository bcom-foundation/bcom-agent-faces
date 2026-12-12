// The user's settings: one JSON file shared with the Python scripts (faces_common.py
// lists the keys). Defaults make the window work with no file at all.
const fs = require('fs'), os = require('os'), path = require('path');

const FILE = process.env.AGENT_FACES_CONFIG || path.join(os.homedir(), '.agent-faces', 'config.json');
const expand = p => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

function load() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
  if (!c || typeof c !== 'object') c = {};
  const claudeAgent = String(c.claudeAgent || 'claude').toLowerCase();
  const claudeDirs = (Array.isArray(c.claudeDirs) && c.claudeDirs.length ? c.claudeDirs : ['~/.claude']).map(expand);
  const codexAgent = String(c.codexAgent || 'codex').toLowerCase(), codexDir = expand(c.codexDir || '~/.codex');
  const antigravityAgent = String(c.antigravityAgent || 'antigravity').toLowerCase();
  // Where each CLI appends the prompts the user sends. From these the window learns which
  // session was spoken to last, and that a session exists before it has reported anything.
  const histories = [
    ...claudeDirs.map(d => ({ file: path.join(d, 'history.jsonl'), session: 'sessionId', time: 'timestamp', perSecond: 1000, dir: 'project', agent: claudeAgent, claude: true })),
    { file: path.join(codexDir, 'history.jsonl'), session: 'session_id', time: 'ts', perSecond: 1, agent: codexAgent },
    { file: expand('~/.gemini/antigravity-cli/history.jsonl'), session: 'conversationId', time: 'timestamp', perSecond: 1000, dir: 'workspace', agent: antigravityAgent },
    ...(Array.isArray(c.histories) ? c.histories : []).filter(h => h && h.file && h.session && h.time && h.agent)
      .map(h => ({ ...h, file: expand(h.file), perSecond: +h.perSecond || 1, agent: String(h.agent).toLowerCase(), claude: false })),
  ];
  return {
    file: FILE,
    data: expand(c.data || '~/.agent-faces/data'),
    names: expand(c.names || ''),
    claudeAgent,
    claudeDirs,
    codexAgent,
    codexDir,
    antigravityAgent,
    histories,
    design: c.design || 'soft',
    animationHz: Math.max(1, Math.min(20, +c.animationHz || 5)),
    agents: c.agents && typeof c.agents === 'object' ? c.agents : {},
    electron: expand(c.electron || ''),
    hotkey: typeof c.hotkey === 'string' ? c.hotkey.trim() : '',
  };
}

module.exports = { load, FILE };
