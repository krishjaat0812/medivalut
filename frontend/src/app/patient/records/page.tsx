"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  FileImage,
  FileText,
  FileUp,
  HeartPulse,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, recordsApi } from "@/lib/api";
import type { HealthRecord } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { formatBytes, formatDate, titleCase } from "@/lib/utils";

function recordIcon(r: HealthRecord) {
  const t = `${r.file_type || ""} ${r.file_name || ""} ${r.category || ""}`.toLowerCase();
  if (t.includes("image") || /\.(png|jpe?g|webp|dcm)$/.test(t)) return FileImage;
  if (t.includes("ecg") || t.includes("heart")) return HeartPulse;
  return FileText;
}

export default function RecordsPage() {
  const { toast } = useToast();
  const { data, loading, error, reload, setData } = useApi<HealthRecord[]>(() => recordsApi.list(), []);
  const inputRef = useRef<HTMLInputElement>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [detail, setDetail] = useState<HealthRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<HealthRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  function openUpload() {
    setFile(null);
    setTitle("");
    setUploadError(null);
    setUploadOpen(true);
  }

  function onPick(f: File | null) {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) {
      setUploadError("File is larger than 25 MB. Choose a smaller file.");
      return;
    }
    setUploadError(null);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
  }

  async function doUpload() {
    if (!file) {
      setUploadError("Choose a file to upload.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const rec = await recordsApi.upload(file, { title: title.trim() || undefined });
      setData((prev) => [rec, ...(prev ?? [])]);
      setUploadOpen(false);
      toast({ kind: "success", title: "Record uploaded", description: `${rec.title} is now in your vault.` });
    } catch (err) {
      setUploadError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function openDetail(r: HealthRecord) {
    setDetail(r);
    setDetailError(null);
    setDetailLoading(true);
    try {
      setDetail(await recordsApi.get(r.id));
    } catch (err) {
      setDetailError(errorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await recordsApi.remove(toDelete.id);
      setData((prev) => (prev ?? []).filter((r) => r.id !== toDelete.id));
      toast({ kind: "success", title: "Record deleted", description: `${toDelete.title} was removed from your vault.` });
      setToDelete(null);
    } catch (err) {
      toast({ kind: "error", title: "Could not delete record", description: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="My Health Records"
        description="Documents stored in your encrypted vault. Only you can open them."
        action={
          <Button onClick={openUpload}>
            <Upload className="h-4 w-4" />
            Upload record
          </Button>
        }
      />

      {error ? (
        <div className="mb-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />
          ))}
        </div>
      ) : (data?.length ?? 0) === 0 ? (
        <div className="surface-card p-6">
          <EmptyState
            icon={<FileUp className="h-5 w-5" />}
            title="Your vault is empty"
            description="Upload a lab report, prescription or scan. It is encrypted before storage and stays under your control."
            action={
              <Button onClick={openUpload} size="sm">
                <Upload className="h-4 w-4" />
                Upload your first record
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          {data!.map((r, i) => {
            const Icon = recordIcon(r);
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.03 }}
                className="surface-card group flex items-center gap-4 p-4 transition hover:border-line/[0.14] sm:px-5"
              >
                <button
                  type="button"
                  onClick={() => openDetail(r)}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line/[0.09] bg-line/[0.03] text-cyan">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg group-hover:text-mint">{r.title}</p>
                    <p className="mt-0.5 truncate text-xs text-sub">
                      {[titleCase(r.category), formatBytes(r.size_bytes), formatDate(r.created_at)]
                        .filter((v) => v && v !== "—")
                        .join(" · ") || r.file_name || "Health document"}
                    </p>
                  </div>
                </button>

                <span className="hidden items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-mint sm:inline-flex">
                  <LockKeyhole className="h-3 w-3" />
                  {r.encrypted === false ? "Not encrypted" : "Encrypted"}
                </span>

                <button
                  type="button"
                  onClick={() => setToDelete(r)}
                  aria-label={`Delete ${r.title}`}
                  className="rounded-lg p-2 text-muted opacity-70 transition hover:bg-red-400/10 hover:text-red-300 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </div>
      )}

      <Modal
        open={uploadOpen}
        onClose={() => (uploading ? null : setUploadOpen(false))}
        title="Upload a health record"
        description="Files are sent to your vault through the backend upload endpoint."
        footer={
          <>
            <Button variant="ghost" onClick={() => setUploadOpen(false)} disabled={uploading}>
              Cancel
            </Button>
            <Button onClick={doUpload} loading={uploading}>
              {uploading ? "Encrypting & uploading…" : "Upload to vault"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {uploadError ? (
            <div role="alert" className="rounded-xl border border-red-400/25 bg-red-400/[0.06] px-3.5 py-2.5 text-xs text-red-200">
              {uploadError}
            </div>
          ) : null}

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onPick(e.dataTransfer.files?.[0] ?? null);
            }}
            className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line/[0.14] bg-line/[0.02] px-4 py-8 text-center"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.07] text-mint">
              {file ? <FileText className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            </span>
            {file ? (
              <>
                <p className="mt-3 max-w-full truncate text-sm font-medium text-fg">{file.name}</p>
                <p className="mt-0.5 text-xs text-muted">{formatBytes(file.size)}</p>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="mt-2 inline-flex items-center gap-1 text-xs text-sub hover:text-fg"
                >
                  <X className="h-3 w-3" /> Choose another file
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm font-medium text-fg">Drop a PDF, image or lab report here</p>
                <p className="mt-1 text-xs text-muted">PDF, JPG, PNG or DICOM · up to 25 MB</p>
                <Button variant="secondary" size="sm" className="mt-4" onClick={() => inputRef.current?.click()}>
                  Browse files
                </Button>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.dcm,.txt,application/pdf,image/*"
              onChange={(e) => onPick(e.target.files?.[0] ?? null)}
            />
          </div>

          <div>
            <label htmlFor="rec-title" className="mb-1.5 block text-[13px] font-medium text-sub">
              Record title (optional)
            </label>
            <input
              id="rec-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. HbA1c lab report — March 2026"
              className="field"
            />
          </div>

          <AnimatePresence>
            {uploading ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-sub">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-mint" />
                  Encrypting and uploading. Keep this window open.
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-line/[0.08]">
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-mint/40 via-mint to-cyan/60" />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.title ?? "Record details"}
        description="Metadata for this health record."
        footer={
          <Button variant="secondary" onClick={() => setDetail(null)}>
            Close
          </Button>
        }
      >
        {detail ? (
          <div className="space-y-4">
            {detailError ? (
              <div role="alert" className="rounded-xl border border-amber-300/25 bg-amber-300/[0.05] px-3.5 py-2.5 text-xs text-amber-200">
                {detailError}
              </div>
            ) : null}
            <div className="flex items-center gap-3 rounded-xl border border-mint/20 bg-mint/[0.05] p-4">
              <ShieldCheck className="h-5 w-5 shrink-0 text-mint" />
              <div>
                <p className="text-sm font-medium text-fg">
                  {detail.encrypted === false ? "Stored without encryption flag" : "Encrypted at rest"}
                </p>
                <p className="mt-0.5 text-xs text-sub">
                  Only you can open this file. Doctors see it only after you approve a specific claim.
                </p>
              </div>
            </div>
            {detailLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : (
              <dl className="overflow-hidden rounded-xl border border-line/[0.08] text-sm">
                {[
                  ["File name", detail.file_name || "—"],
                  ["File type", detail.file_type || "—"],
                  ["Category", titleCase(detail.category)],
                  ["Size", formatBytes(detail.size_bytes)],
                  ["Uploaded", formatDate(detail.created_at)],
                  ["Record ID", detail.id || "—"],
                ].map(([k, v], idx) => (
                  <div
                    key={k}
                    className={`flex items-start justify-between gap-4 px-4 py-2.5 ${idx % 2 ? "bg-line/[0.02]" : ""}`}
                  >
                    <dt className="shrink-0 text-xs text-muted">{k}</dt>
                    <dd className="break-all text-right text-xs font-medium text-fg">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => (deleting ? null : setToDelete(null))}
        title="Delete this record?"
        description="This removes the record from your vault. Approved doctors will lose access to it."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)} disabled={deleting}>
              Keep record
            </Button>
            <Button variant="dangerSolid" onClick={confirmDelete} loading={deleting}>
              Delete record
            </Button>
          </>
        }
      >
        <p className="text-sm text-sub">
          <span className="font-medium text-fg">{toDelete?.title}</span> will be permanently removed from your health locker.
        </p>
      </Modal>
    </div>
  );
}
