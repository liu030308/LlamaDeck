import fs from 'node:fs';
import path from 'node:path';

function inferQuantization(filename) {
  const m = filename.match(/(IQ\d_[A-Z0-9_]+|Q\d_[A-Z0-9_]+|F16|F32|BF16|MXFP4)/i);
  return m ? m[1].toUpperCase() : 'GGUF';
}

function inferParamSize(filename) {
  const m = filename.match(/(?:^|[-_.\s])(\d+(?:\.\d+)?[BM])(?:[-_.\s]|$)/i);
  return m ? m[1].toUpperCase() : '';
}

function buildModelEntry(fullPath, baseDir, imported = false) {
  const stat = fs.statSync(fullPath);
  const filename = path.basename(fullPath);
  return {
    id: fullPath,
    name: filename.replace(/\.gguf$/i, ''),
    filename,
    path: fullPath,
    relativePath: baseDir ? path.relative(baseDir, fullPath) : filename,
    sizeBytes: stat.size,
    sizeGB: Number((stat.size / 1024 ** 3).toFixed(2)),
    quantization: inferQuantization(filename),
    paramSize: inferParamSize(filename),
    modifiedAt: stat.mtimeMs,
    imported,
  };
}

function walkGgufFiles(dir, baseDir, acc = [], depth = 0) {
  if (!dir || !fs.existsSync(dir) || depth > 4) return acc;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkGgufFiles(fullPath, baseDir, acc, depth + 1);
    } else if (entry.isFile() && /\.gguf$/i.test(entry.name)) {
      try {
        acc.push(buildModelEntry(fullPath, baseDir, false));
      } catch {
        // Skip unreadable files
      }
    }
  }
  return acc;
}

export function scanLocalModels(modelsDir, importedPaths = []) {
  const list = walkGgufFiles(modelsDir, modelsDir);
  const seen = new Set(list.map((m) => path.normalize(m.path).toLowerCase()));

  for (const rawPath of importedPaths || []) {
    if (!rawPath) continue;
    const norm = path.normalize(rawPath);
    const key = norm.toLowerCase();
    if (seen.has(key)) continue;
    try {
      if (fs.existsSync(norm) && fs.statSync(norm).isFile() && /\.gguf$/i.test(norm)) {
        list.push(buildModelEntry(norm, null, true));
        seen.add(key);
      }
    } catch {
      // Skip inaccessible imported files
    }
  }

  return list.sort((a, b) => b.modifiedAt - a.modifiedAt);
}
