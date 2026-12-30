import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { BRIEF } from './brief.js';
import { AdminError, createAdminClient } from './client.js';
import { registerLibraryTools } from './tools.js';

/**
 * Serveur MCP de Praktis (stdio) : éditer la bibliothèque servie par le proxy depuis Claude, via les
 * routes `/admin/library` du proxy. Rien n'est écrit ici : le proxy valide, historise et
 * synthétise les voix. Configuration dans mcp/.env (voir .env.example).
 *
 * stdout est réservé au protocole : aucun console.log.
 */

const DEFAULT_PROXY_URL = 'http://127.0.0.1:8787';

try {
  process.loadEnvFile(new URL('../.env', import.meta.url));
} catch {
  // pas de mcp/.env : variables d'environnement seules
}

function getClient() {
  const token = process.env.PRAKTIS_ADMIN_TOKEN?.trim();
  if (!token)
    throw new AdminError(
      0,
      'PRAKTIS_ADMIN_TOKEN manquant : ajoute-le dans mcp/.env (même valeur que ADMIN_TOKEN du proxy).',
    );
  return createAdminClient({
    baseUrl: process.env.PRAKTIS_PROXY_URL?.trim() || DEFAULT_PROXY_URL,
    token,
  });
}

const server = new McpServer(
  { name: 'praktis', version: '0.1.0' },
  {
    instructions:
      'Édition de la bibliothèque Praktis servie par le proxy. Avant d’écrire un texte, lire library_rules et vérifier avec library_check ; un nouveau texte part en brouillon sauf demande explicite de publication.',
  },
);

registerLibraryTools(server, getClient);

server.registerPrompt(
  'library_brief',
  {
    title: 'Écrire pour la bibliothèque',
    description: 'Les règles éditoriales des textes de la bibliothèque Praktis.',
  },
  () => ({ messages: [{ role: 'user', content: { type: 'text', text: BRIEF } }] }),
);

await server.connect(new StdioServerTransport());
console.error(
  `praktis-mcp prêt — proxy ${process.env.PRAKTIS_PROXY_URL?.trim() || DEFAULT_PROXY_URL}`,
);
