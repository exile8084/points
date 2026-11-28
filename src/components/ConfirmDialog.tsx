import { useEffect, useRef } from 'react';

export interface Confirmation {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface Props {
  confirmation: Confirmation | null;
  onClose: () => void;
}

export function ConfirmDialog({ confirmation, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (confirmation && !dialog.open) dialog.showModal();
    if (!confirmation && dialog.open) dialog.close();
  }, [confirmation]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="confirm-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-6 shadow-2xl backdrop:bg-slate-900/50"
    >
      {confirmation && (
        <>
          <h2 id="confirm-title" className="text-lg font-bold break-words text-slate-900">
            {confirmation.title}
          </h2>
          <p className="mt-2 text-sm break-words text-slate-600">{confirmation.message}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={onClose} autoFocus>
              취소
            </button>
            <button
              type="button"
              className={`btn ${confirmation.danger ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => {
                onClose();
                confirmation.onConfirm();
              }}
            >
              {confirmation.confirmLabel}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
