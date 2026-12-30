import { useEffect, useId, useRef } from 'react'
import { QuarterTurnSpinner } from '../../../../assets/01-quarter-turn-spinner-react/adapters/react/QuarterTurnSpinner.js'
import spinnerOptions from '../../../../assets/01-quarter-turn-spinner-react/quarter-turn-spinner.options.js'
import { formatDisplayValue } from '../lib/formatDisplayValue.js'
import './ui.css'

const loadingSpinnerOptions = Object.freeze({
  ...spinnerOptions,
  size: 48,
  weight: 6,
  ink: '#087ca7',
  accent: '#f29f38',
  period: 1.5,
})

export function Button({
  variant = 'primary',
  type = 'button',
  busy = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const classes = ['ui-button', `ui-button--${variant}`, className]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      {...props}
      className={classes}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      {busy && <span className="ui-button-spinner" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function Field({
  id,
  label,
  hint,
  error,
  className = '',
  ...inputProps
}) {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [
    inputProps['aria-describedby'],
    hint && hintId,
    error && errorId,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ui-field">
      <label className="ui-field-label" htmlFor={id}>{label}</label>
      <input
        {...inputProps}
        className={['ui-field-input', className].filter(Boolean).join(' ')}
        id={id}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : inputProps['aria-invalid']}
      />
      {hint && <span className="ui-field-hint" id={hintId}>{hint}</span>}
      {error && <span className="ui-field-error" id={errorId}>{error}</span>}
    </div>
  )
}

export function SelectField({
  id,
  label,
  options,
  hint,
  error,
  className = '',
  ...selectProps
}) {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [
    selectProps['aria-describedby'],
    hint && hintId,
    error && errorId,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ui-field">
      <label className="ui-field-label" htmlFor={id}>{label}</label>
      <select
        {...selectProps}
        className={['ui-field-input', className].filter(Boolean).join(' ')}
        id={id}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : selectProps['aria-invalid']}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <span className="ui-field-hint" id={hintId}>{hint}</span>}
      {error && <span className="ui-field-error" id={errorId}>{error}</span>}
    </div>
  )
}

export function Feedback({ tone = 'info', className = '', children, ...props }) {
  const role = tone === 'error' || tone === 'warning' ? 'alert' : 'status'

  return (
    <div
      {...props}
      className={['ui-feedback', `ui-feedback--${tone}`, className]
        .filter(Boolean)
        .join(' ')}
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
    >
      {children}
    </div>
  )
}

export function LoadingState({ message = 'Loading', className = '' }) {
  return (
    <div
      className={['ui-loading-state', className].filter(Boolean).join(' ')}
      role="status"
      aria-live="polite"
    >
      <QuarterTurnSpinner
        className="quarter-turn-spinner-mount ui-loading-indicator"
        options={loadingSpinnerOptions}
        aria-hidden="true"
      />
      <span>{message}</span>
    </div>
  )
}

export function Badge({ tone = 'neutral', className = '', children, ...props }) {
  return (
    <span
      {...props}
      className={['ui-badge', `ui-badge--${tone}`, className]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </span>
  )
}

export function StatusBadge({ status, tone }) {
  const normalized = String(status || '').toLowerCase()
  const resolvedTone = tone || (
    ['active', 'approved', 'completed', 'enrolled', 'published', 'paid', 'present', 'read'].includes(normalized)
      ? 'success'
      : ['pending', 'scheduled', 'draft', 'late', 'unread', 'due'].includes(normalized)
        ? 'warning'
        : ['overdue', 'inactive', 'withdrawn', 'transferred', 'rejected', 'error', 'unavailable'].includes(normalized)
          ? 'danger'
          : 'neutral'
  )
  return <Badge tone={resolvedTone}>{formatDisplayValue(status) || 'Unknown'}</Badge>
}

export function PageHeader({ eyebrow, title, description, metadata = [], actions }) {
  return (
    <header className="ui-page-header">
      <div className="ui-page-header-copy">
        {eyebrow && <p className="ui-page-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="ui-page-description">{description}</p>}
        {metadata.length > 0 && (
          <ul className="ui-page-metadata" aria-label="Learner details">
            {metadata.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
      {actions && <div className="ui-page-header-actions">{actions}</div>}
    </header>
  )
}

export function StatCard({ title, value, description, status, onClick, className = '' }) {
  const content = (
    <>
      <span className="ui-stat-card-title">{title}</span>
      <strong className="ui-stat-card-value">{value}</strong>
      <span className="ui-stat-card-description">{description}</span>
      {status && <StatusBadge status={status} />}
    </>
  )
  const classes = ['ui-stat-card', onClick && 'is-interactive', className]
    .filter(Boolean)
    .join(' ')

  return onClick ? (
    <button className={classes} type="button" onClick={onClick}>
      {content}
    </button>
  ) : (
    <article className={classes}>{content}</article>
  )
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="ui-empty-state" role="status">
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', error, onRetry }) {
  return (
    <div className="ui-error-state">
      <Feedback tone="error">
        <strong>{title}</strong>
        {error && <p>{error}</p>}
      </Feedback>
      {onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function Card({ as: Element = 'section', className = '', children, ...props }) {
  return (
    <Element
      {...props}
      className={['ui-card', className].filter(Boolean).join(' ')}
    >
      {children}
    </Element>
  )
}

export function DataTable({
  columns,
  rows,
  rowKey = 'id',
  caption,
  emptyMessage = 'No records to show.',
}) {
  if (columns.length === 0) {
    throw new Error('DataTable requires at least one column.')
  }

  return (
    <div className="ui-table-scroll">
      <table className="ui-table">
        {caption && <caption className="visually-hidden">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => (
              <th scope="col" key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="ui-table-empty" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
              >
                {columns.map((column) => (
                  <td key={column.key}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
}) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  function closeDialog() {
    if (dialogRef.current?.open) {
      dialogRef.current.close()
    } else {
      onOpenChange(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="ui-dialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDialog()
      }}
    >
      <header className="ui-dialog-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description && <p id={descriptionId}>{description}</p>}
        </div>
        <Button
          className="ui-dialog-close"
          variant="quiet"
          aria-label="Close dialog"
          onClick={closeDialog}
        >
          <span aria-hidden="true">×</span>
        </Button>
      </header>
      <div className="ui-dialog-body">{children}</div>
      {actions && <footer className="ui-dialog-actions">{actions}</footer>}
    </dialog>
  )
}

export function Tabs({ label, tabs, selectedId, onChange }) {
  const idPrefix = useId()
  const tabRefs = useRef(new Map())
  const enabledTabs = tabs.filter((tab) => !tab.disabled)
  const selectedTab =
    tabs.find((tab) => tab.id === selectedId && !tab.disabled) ?? enabledTabs[0]

  if (!selectedTab) {
    throw new Error('Tabs requires at least one enabled tab.')
  }

  const selectedIndex = tabs.indexOf(selectedTab)

  function handleKeyDown(event, tab) {
    const currentIndex = enabledTabs.findIndex((item) => item.id === tab.id)
    let nextIndex

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % enabledTabs.length
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + enabledTabs.length) % enabledTabs.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = enabledTabs.length - 1
    } else {
      return
    }

    event.preventDefault()
    const nextTab = enabledTabs[nextIndex]
    onChange(nextTab.id)
    tabRefs.current.get(nextTab.id)?.focus()
  }

  return (
    <div className="ui-tabs">
      <div className="ui-tab-list" role="tablist" aria-label={label}>
        {tabs.map((tab, index) => (
          <button
            ref={(element) => {
              if (element) {
                tabRefs.current.set(tab.id, element)
              } else {
                tabRefs.current.delete(tab.id)
              }
            }}
            className="ui-tab"
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${index}`}
            aria-controls={`${idPrefix}-panel`}
            aria-selected={selectedTab.id === tab.id}
            tabIndex={selectedTab.id === tab.id ? 0 : -1}
            disabled={tab.disabled}
            key={tab.id}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, tab)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        className="ui-tab-panel"
        role="tabpanel"
        id={`${idPrefix}-panel`}
        aria-labelledby={`${idPrefix}-tab-${selectedIndex}`}
        tabIndex={0}
      >
        {selectedTab.panel}
      </div>
    </div>
  )
}

export function FilterBar({
  children,
  onClear,
  clearLabel = 'Clear filters',
  className = '',
}) {
  return (
    <div
      className={['ui-filter-bar', className].filter(Boolean).join(' ')}
      role="group"
      aria-label="Filters"
    >
      <div className="ui-filter-controls">{children}</div>
      {onClear && (
        <Button variant="quiet" onClick={onClear}>
          {clearLabel}
        </Button>
      )}
    </div>
  )
}
