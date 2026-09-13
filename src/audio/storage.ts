import { Directory, File, Paths } from 'expo-file-system';

const ROOT = 'recordings';

/** Dossier racine des prises, créé au besoin. */
export function recordingsDir(): Directory {
  const dir = new Directory(Paths.document, ROOT);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Chemin relatif d'une prise (stocké en BD). */
export function takeRelativePath(sessionId: string, index: number): string {
  return `${ROOT}/${sessionId}/${index}.m4a`;
}

/** Fichier absolu à partir d'un chemin relatif BD. */
export function fileFor(relativePath: string): File {
  return new File(Paths.document, relativePath);
}

/** Déplace un enregistrement temporaire vers son emplacement définitif ; renvoie le chemin relatif. */
export async function storeTake(
  tempUri: string,
  sessionId: string,
  index: number,
): Promise<string> {
  const rel = takeRelativePath(sessionId, index);
  const dir = new Directory(Paths.document, ROOT, sessionId);
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(Paths.document, rel);
  if (dest.exists) dest.delete();
  await new File(tempUri).move(dest);
  return rel;
}

/** Supprime des fichiers audio ; ignore ceux déjà absents. */
export async function purgeAudioFiles(relativePaths: string[]): Promise<void> {
  for (const p of relativePaths) {
    try {
      const f = fileFor(p);
      if (f.exists) f.delete();
    } catch {
      // déjà supprimé ou inaccessible : rien à faire
    }
  }
}

/** Taille totale des enregistrements et des audios de modèles, en octets. */
export function recordingsSize(): number {
  let total = 0;
  const walk = (d: Directory) => {
    for (const entry of d.list()) {
      if (entry instanceof Directory) walk(entry);
      else total += entry.size ?? 0;
    }
  };
  for (const name of [ROOT, 'tts']) {
    const dir = new Directory(Paths.document, name);
    if (dir.exists) walk(dir);
  }
  return total;
}
