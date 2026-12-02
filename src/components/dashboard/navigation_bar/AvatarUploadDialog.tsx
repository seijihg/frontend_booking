"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, Transition } from "@headlessui/react";

import { getErrorMessage } from "@/api/errors";
import Alert from "@/components/common/Alert";
import UserAvatar from "@/components/dashboard/navigation_bar/UserAvatar";
import { useRemoveAvatar, useUploadAvatar } from "@/hooks/useUser";
import { useUserStore } from "@/stores/userStore";

const MAX_BYTES = 1_048_576;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/gif"];

interface AvatarUploadDialogProps {
  open: boolean;
  onClose: () => void;
}

type AlertState = { show: boolean; type: "success" | "error"; message: string };
const NO_ALERT: AlertState = { show: false, type: "success", message: "" };

export default function AvatarUploadDialog({
  open,
  onClose,
}: AvatarUploadDialogProps) {
  const { user } = useUserStore();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [alertState, setAlertState] = useState<AlertState>(NO_ALERT);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const upload = useUploadAvatar(user?.id ?? 0);
  const remove = useRemoveAvatar(user?.id ?? 0);
  const pending = upload.isPending || remove.isPending;

  const previewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file]
  );
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  // Reset the selection whenever the dialog closes.
  useEffect(() => {
    if (!open) {
      setFile(null);
      setFileError(null);
      setAlertState(NO_ALERT);
      if (inputRef.current) inputRef.current.value = "";
    }
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    setAlertState(NO_ALERT);
    if (!picked) {
      setFile(null);
      setFileError(null);
      return;
    }
    if (picked.size > MAX_BYTES) {
      setFile(null);
      setFileError("Image must be 1 MB or smaller.");
      return;
    }
    if (!ACCEPTED.includes(picked.type)) {
      setFile(null);
      setFileError("Unsupported image format. Use JPEG, PNG, WebP or GIF.");
      return;
    }
    setFileError(null);
    setFile(picked);
  };

  const finish = (message: string) => {
    setAlertState({ show: true, type: "success", message });
    closeTimer.current = setTimeout(onClose, 1000);
  };

  const fail = (err: unknown) =>
    setAlertState({
      show: true,
      type: "error",
      message: getErrorMessage(err, "Failed to update your photo."),
    });

  const handleUpload = async () => {
    if (!file) return;
    try {
      await upload.mutateAsync(file);
      finish("Your photo was updated.");
    } catch (err) {
      fail(err);
    }
  };

  const handleRemove = async () => {
    try {
      await remove.mutateAsync();
      finish("Your photo was removed.");
    } catch (err) {
      fail(err);
    }
  };

  const handleClose = () => {
    if (!pending) onClose();
  };

  return (
    <Transition.Root show={open} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={handleClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" />
        </Transition.Child>

        <div className="fixed inset-0 z-10 overflow-y-auto">
          <div className="flex min-h-full items-end justify-center p-0 text-center sm:items-center sm:p-4">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
              enterTo="opacity-100 translate-y-0 sm:scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 translate-y-0 sm:scale-100"
              leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
            >
              <Dialog.Panel className="relative w-full transform overflow-hidden rounded-t-lg bg-white px-4 pb-4 pt-5 text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-md sm:rounded-lg sm:p-6">
                <Dialog.Title
                  as="h3"
                  className="text-lg font-semibold leading-6 text-gray-900"
                >
                  Change photo
                </Dialog.Title>

                <div className="mt-4 space-y-4">
                  <div className="flex justify-center">
                    <div className="h-24 w-24 overflow-hidden rounded-full">
                      {previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={previewUrl}
                          alt="Selected photo preview"
                          className="h-24 w-24 rounded-full object-cover"
                        />
                      ) : (
                        <div
                          className="origin-top-left"
                          style={{ transform: "scale(2.4)" }}
                        >
                          <UserAvatar user={user} size={40} />
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <input
                      ref={inputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleFileChange}
                      disabled={pending}
                      className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      JPEG, PNG, WebP or GIF. Max 1 MB.
                    </p>
                    {fileError && (
                      <p className="mt-1 text-sm text-red-600" role="alert">
                        {fileError}
                      </p>
                    )}
                  </div>

                  <Alert
                    show={alertState.show}
                    type={alertState.type}
                    message={alertState.message}
                    onDismiss={() => setAlertState(NO_ALERT)}
                  />
                </div>

                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={pending}
                    className="rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  {user?.avatar_url && (
                    <button
                      type="button"
                      onClick={handleRemove}
                      disabled={pending}
                      className="rounded-md bg-white px-3 py-2 text-sm font-semibold text-red-600 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Remove photo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={!file || !!fileError || pending}
                    className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {upload.isPending ? "Uploading…" : "Upload"}
                  </button>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
}
