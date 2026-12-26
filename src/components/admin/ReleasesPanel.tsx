import { Link2, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { extractFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  createReleaseFromUpload,
  deleteRelease,
  fetchAllReleasesAdmin,
  saveReleaseDocument,
  setReleaseAsLatest,
  type ReleaseDoc,
} from '../../lib/firestoreService';
import { formatBytes, formatDate } from '../../lib/format';
import { isValidHttpUrl } from '../../lib/licenseKeys';
import { PLATFORM_LABELS, type PlatformId } from '../../lib/plans';

interface ReleasesPanelProps {
  onMutated: () => void;
}

export function ReleasesPanel({ onMutated }: ReleasesPanelProps) {
  const [releases, setReleases] = useState<ReleaseDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'storage' | 'url'>('url');
  const [platform, setPlatform] = useState<PlatformId>('windows');
  const [version, setVersion] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [isLatest, setIsLatest] = useState(true);

  // Storage upload fields
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // External direct URL fields
  const [externalUrl, setExternalUrl] = useState('');
  const [externalFileName, setExternalFileName] = useState('');
  const [externalFileSizeMb, setExternalFileSizeMb] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadReleases = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAllReleasesAdmin();
      setReleases(list);
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!version.trim()) {
      setError('Weka namba ya toleo (mf. 0.1.0).');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'storage') {
        if (!file) {
          setError('Chagua faili la installer kupakia.');
          setSaving(false);
          return;
        }
        setProgress(0);
        await createReleaseFromUpload({
          platform,
          version,
          releaseNotes,
          isLatest,
          file,
          onProgress: (pct) => setProgress(pct),
        });
        setNotice(
          `Toleo ${version.trim()} (${PLATFORM_LABELS[platform].label}) limepakiwa kwenye Firebase Storage.`
        );
        setFile(null);
        setProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else {
        if (!isValidHttpUrl(externalUrl)) {
          setError('Weka kiungo sahihi kinachoanza na https://');
          setSaving(false);
          return;
        }
        const urlParts = externalUrl.trim().split('/');
        const fallbackName =
          urlParts[urlParts.length - 1]?.split('?')[0] ||
          `BibliaTakatifu-${version.trim()}${PLATFORM_LABELS[platform].ext}`;
        const mb = Number(externalFileSizeMb);
        const bytes = Number.isFinite(mb) && mb > 0 ? Math.round(mb * 1024 * 1024) : 0;

        await saveReleaseDocument({
          platform,
          version,
          fileName: externalFileName.trim() || fallbackName,
          downloadUrl: externalUrl.trim(),
          fileSize: bytes,
          releaseNotes,
          isLatest,
        });
        setNotice(
          `Toleo ${version.trim()} (${PLATFORM_LABELS[platform].label}) limehifadhiwa kwa kiungo cha moja kwa moja.`
        );
        setExternalUrl('');
        setExternalFileName('');
        setExternalFileSizeMb('');
      }

      setVersion('');
      setReleaseNotes('');
      await loadReleases();
      onMutated();
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetLatest = async (rel: ReleaseDoc) => {
    setError(null);
    try {
      await setReleaseAsLatest(rel);
      await loadReleases();
      onMutated();
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    }
  };

  const handleDelete = async (rel: ReleaseDoc) => {
    setError(null);
    try {
      await deleteRelease(rel);
      setConfirmDeleteId(null);
      await loadReleases();
      onMutated();
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    }
  };

  const expectedExt = PLATFORM_LABELS[platform].ext;

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSubmit}
        className="p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-sans text-base font-semibold text-[#111827]">
              Ongeza Toleo Jipya (Installer)
            </h2>
            <p className="text-sm text-[#4B5563]">
              Tumia kiungo cha nje (GitHub Releases / Free Spark plan) au pakia
              moja kwa moja kwenye Firebase Storage.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-md w-fit shrink-0">
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                mode === 'url'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Kiungo cha Nje (URL)
            </button>
            <button
              type="button"
              onClick={() => setMode('storage')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                mode === 'storage'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Firebase Storage
            </button>
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-sm text-[#065F46]">
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Mfumo (Platform)</span>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as PlatformId)}
              className="w-full px-3 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            >
              <option value="windows">Windows (.exe)</option>
              <option value="linux_appimage">Linux AppImage (.AppImage)</option>
              <option value="linux_deb">Linux DEB (.deb)</option>
              <option value="linux_rpm">Linux RPM (.rpm)</option>
              <option value="macos">macOS (.dmg)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Toleo (Version)</span>
            <input
              type="text"
              required
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="0.1.0"
              className="w-full px-3 py-2.5 text-sm font-mono rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>
        </div>

        {mode === 'url' ? (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <label className="block space-y-1.5 sm:col-span-6">
              <span className="text-sm font-medium text-[#111827]">
                Kiungo cha Moja kwa Moja ({expectedExt})
              </span>
              <input
                type="url"
                required
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder={`https://github.com/.../BibliaTakatifu-0.1.0${expectedExt}`}
                className="w-full px-3 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5 sm:col-span-4">
              <span className="text-sm font-medium text-[#111827]">
                Jina la Faili (Si lazima)
              </span>
              <input
                type="text"
                value={externalFileName}
                onChange={(e) => setExternalFileName(e.target.value)}
                placeholder={`BibliaTakatifu${expectedExt}`}
                className="w-full px-3 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-sm font-medium text-[#111827]">
                Ukubwa (MB)
              </span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={externalFileSizeMb}
                onChange={(e) => setExternalFileSizeMb(e.target.value)}
                placeholder="45.2"
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">
                Chagua Faili ({expectedExt})
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept={expectedExt}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full text-sm text-[#4B5563] file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-[#F3F4F6] file:text-[#111827] hover:file:bg-[#E5E7EB]"
              />
            </label>
            {saving && progress > 0 && (
              <div className="space-y-1">
                <div className="h-2 w-full rounded bg-[#ECEEF0] overflow-hidden">
                  <div
                    className="h-full bg-[#1B365D] transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="text-xs font-mono text-[#4B5563] tabular-nums">
                  Inapakia: {progress}%
                </p>
              </div>
            )}
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[#111827]">
            Maelezo ya Toleo (Release Notes)
          </span>
          <textarea
            rows={2}
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            placeholder="Maboresho au marekebisho kwenye toleo hili..."
            className="w-full px-3 py-2 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={isLatest}
              onChange={(e) => setIsLatest(e.target.checked)}
              className="w-4 h-4 accent-[#1B365D]"
            />
            <span>Weka kama toleo la hivi karibuni (Set as Latest)</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 whitespace-nowrap"
          >
            {mode === 'url' ? (
              <Link2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Upload className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {saving
                ? 'Inahifadhi...'
                : mode === 'url'
                ? 'Hifadhi Kiungo'
                : 'Pakia Installer'}
            </span>
          </button>
        </div>
      </form>

      {/* Uploaded Installers List */}
      <div className="border border-[#E4E6E8] rounded-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E6E8] bg-[#F9F9F7] text-xs font-semibold text-[#4B5563]">
                <th className="py-3 px-4 whitespace-nowrap">Mfumo</th>
                <th className="py-3 px-4 whitespace-nowrap">Toleo</th>
                <th className="py-3 px-4 whitespace-nowrap">Chanzo / Faili</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Ukubwa</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Upakuaji</th>
                <th className="py-3 px-4 whitespace-nowrap">Tarehe</th>
                <th className="py-3 px-4 whitespace-nowrap">Hali</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Hatua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F5]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-[#6B7280]">
                    Inapakia matoleo...
                  </td>
                </tr>
              ) : releases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-[#6B7280]">
                    Hakuna toleo lililohifadhiwa bado.
                  </td>
                </tr>
              ) : (
                releases.map((rel) => (
                  <tr key={rel.id} className="hover:bg-[#FAFAF9]">
                    <td className="py-3 px-4 font-medium text-[#111827] whitespace-nowrap">
                      {PLATFORM_LABELS[rel.platform]?.label ?? rel.platform}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#111827] whitespace-nowrap">
                      {rel.version}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4B5563] max-w-[220px] truncate">
                      <a
                        href={rel.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#111827]"
                      >
                        {rel.fileName}
                      </a>
                      <span className="ml-1.5 text-[#6B7280]">
                        · {rel.storagePath ? 'Storage' : 'URL'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#4B5563] text-right whitespace-nowrap tabular-nums">
                      {rel.fileSize > 0 ? formatBytes(rel.fileSize) : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#111827] text-right whitespace-nowrap tabular-nums">
                      {rel.downloadCount.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4B5563] whitespace-nowrap tabular-nums">
                      {formatDate(rel.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {rel.isLatest ? (
                        <span className="font-medium text-emerald-800">Latest</span>
                      ) : (
                        <span className="text-[#6B7280]">Ya zamani</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {!rel.isLatest && (
                          <button
                            type="button"
                            onClick={() => void handleSetLatest(rel)}
                            className="px-2.5 py-1 text-xs font-medium text-[#1B365D] border border-[#E4E6E8] rounded hover:bg-[#F3F4F6]"
                          >
                            Weka Latest
                          </button>
                        )}
                        {confirmDeleteId === rel.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDelete(rel)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-[#991B1B] rounded"
                            >
                              Thibitisha
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-[#4B5563]"
                            >
                              Ghairi
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Futa toleo ${rel.version}`}
                            onClick={() => setConfirmDeleteId(rel.id)}
                            className="p-1.5 text-[#6B7280] hover:text-[#991B1B] rounded"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
