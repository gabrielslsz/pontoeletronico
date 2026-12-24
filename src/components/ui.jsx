import { useEffect } from 'react';

export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'bg-surface3 text-muted',
    accent: 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent',
    green: 'bg-[color-mix(in_srgb,var(--green)_14%,transparent)] text-ok',
    yellow: 'bg-[color-mix(in_srgb,var(--yellow)_15%,transparent)] text-warn',
    red: 'bg-[color-mix(in_srgb,var(--red)_14%,transparent)] text-danger',
    purple: 'bg-[color-mix(in_srgb,var(--purple)_14%,transparent)] text-purple',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${tones[tone] || tones.neutral} ${className}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    no_horario: ['green', 'No horário'],
    atraso: ['yellow', 'Atraso'],
    hora_extra: ['red', 'Hora extra'],
    em_andamento: ['accent', 'Em andamento'],
  };
  const [tone, label] = map[status] || ['neutral', status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function EmptyState({ children, className = '' }) {
  return (
    <div className={`text-center py-7 px-3 text-sm text-muted border border-dashed border-line-strong rounded-xl ${className}`}>
      {children}
    </div>
  );
}

export function Modal({ open, onClose, title, icon, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape' && onClose) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04080f]/75 backdrop-blur-sm anim-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}
      role="dialog" aria-modal="true" aria-label={title}
    >
      <div className={`w-full ${wide ? 'max-w-xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-line-strong p-6 shadow-2xl anim-in`}>
        {icon && <div className="text-3xl mb-3">{icon}</div>}
        {title && <h2 className="text-lg font-bold mb-2">{title}</h2>}
        <div className="text-sm text-muted">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2.5 mt-5">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, text, okLabel = 'Confirmar', onConfirm, onCancel }) {
  return (
    <Modal
      open={open} onClose={onCancel} title={title}
      footer={<>
        <button className="btn btn-ghost" type="button" onClick={onCancel}>Cancelar</button>
        <button className="btn btn-danger" type="button" onClick={onConfirm}>{okLabel}</button>
      </>}
    >
      <p>{text}</p>
    </Modal>
  );
}
