import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabaseClient } from '../lib/supabase.js'
import { errorMessage } from '../lib/errorMessage.js'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Feedback,
  Field,
  LoadingState,
  SelectField,
  Tabs,
} from './ui.jsx'
import './FeesPayments.css'

const emptyFeeItem = { code: '', name: '', description: '', currency_code: '' }
const emptyFeeStructure = {
  academic_year_id: '',
  class_level_id: '',
  class_stream_id: '',
  fee_item_id: '',
  amount: '',
  due_date: '',
}
const emptyInvoiceDraft = {
  academic_year_id: '',
  class_level_id: '',
  class_stream_id: '',
  student_id: '',
  due_date: '',
}
const emptyPaymentDraft = {
  student_id: '',
  invoice_id: '',
  amount: '',
  allocation_amount: '',
  currency_code: '',
  method: 'cash',
  external_reference: '',
  payer_name: '',
}

function messageFor(error, action) {
  return `${action}: ${error.message}`
}

function formatMoney(amount, currencyCode) {
  const value = Number(amount || 0)
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
    }).format(value)
  } catch {
    return `${currencyCode} ${value.toFixed(2)}`
  }
}

function FeesPayments({
  viewableSchoolIds,
  manageableSchoolIds,
  adjustableSchoolIds,
  reversibleSchoolIds,
}) {
  const viewableIds = useMemo(() => [...viewableSchoolIds], [viewableSchoolIds])
  const manageableIds = useMemo(() => [...manageableSchoolIds], [manageableSchoolIds])
  const adjustableIds = useMemo(() => [...adjustableSchoolIds], [adjustableSchoolIds])
  const reversibleIds = useMemo(() => [...reversibleSchoolIds], [reversibleSchoolIds])
  const [schools, setSchools] = useState([])
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [feeItems, setFeeItems] = useState([])
  const [feeStructures, setFeeStructures] = useState([])
  const [years, setYears] = useState([])
  const [levels, setLevels] = useState([])
  const [streams, setStreams] = useState([])
  const [learners, setLearners] = useState([])
  const [balances, setBalances] = useState([])
  const [invoiceItems, setInvoiceItems] = useState([])
  const [adjustments, setAdjustments] = useState([])
  const [payments, setPayments] = useState([])
  const [allocations, setAllocations] = useState([])
  const [receipts, setReceipts] = useState([])
  const [auditHistory, setAuditHistory] = useState([])
  const [feeItemDraft, setFeeItemDraft] = useState(emptyFeeItem)
  const [feeStructureDraft, setFeeStructureDraft] = useState(emptyFeeStructure)
  const [editingFeeItemId, setEditingFeeItemId] = useState('')
  const [editingFeeStructureId, setEditingFeeStructureId] = useState('')
  const [invoiceDraft, setInvoiceDraft] = useState(emptyInvoiceDraft)
  const [selectedStructureIds, setSelectedStructureIds] = useState([])
  const [paymentDraft, setPaymentDraft] = useState(emptyPaymentDraft)
  const [allocationDraft, setAllocationDraft] = useState({
    payment_id: '',
    invoice_id: '',
    amount: '',
  })
  const [adjustmentDraft, setAdjustmentDraft] = useState({
    invoice_id: '',
    adjustment_type: 'discount',
    amount: '',
    reason: '',
  })
  const [reversalDraft, setReversalDraft] = useState({ payment_id: '', reason: '' })
  const [activeTab, setActiveTab] = useState('fees')
  const [isLoadingSchools, setIsLoadingSchools] = useState(true)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const latestRequest = useRef(0)

  const canManage = manageableIds.includes(selectedSchoolId)
  const canAdjust = adjustableIds.includes(selectedSchoolId)
  const canReverse = reversibleIds.includes(selectedSchoolId)
  const schoolIdsKey = viewableIds.join('|')
  const studentById = useMemo(
    () => new Map(learners.map((learner) => [learner.student_id, learner])),
    [learners],
  )
  const balanceByInvoiceId = useMemo(
    () => new Map(balances.map((invoice) => [invoice.invoice_id, invoice])),
    [balances],
  )
  const allocationsByPaymentId = useMemo(() => {
    const grouped = new Map()
    for (const allocation of allocations) {
      grouped.set(
        allocation.payment_id,
        (grouped.get(allocation.payment_id) || 0) + Number(allocation.amount),
      )
    }
    return grouped
  }, [allocations])

  useEffect(() => {
    let active = true

    async function loadSchools() {
      setIsLoadingSchools(true)
      if (!supabaseClient) {
        setError('Supabase is not configured.')
        setIsLoadingSchools(false)
        return
      }
      if (viewableIds.length === 0) {
        setSchools([])
        setSelectedSchoolId('')
        setIsLoadingSchools(false)
        return
      }

      const { data, error: requestError } = await supabaseClient
        .from('schools')
        .select('id, name')
        .in('id', viewableIds)
        .order('name')
      if (!active) return
      if (requestError) {
        setSchools([])
        setError(messageFor(requestError, 'Unable to load schools'))
      } else {
        setSchools(data)
        setSelectedSchoolId((current) =>
          data.some((school) => school.id === current) ? current : data[0]?.id || '',
        )
        setError('')
      }
      setIsLoadingSchools(false)
    }

    loadSchools().catch((requestError) => {
      if (!active) return
      setError(requestError instanceof Error ? requestError.message : 'Unable to load schools.')
      setIsLoadingSchools(false)
    })
    return () => {
      active = false
    }
  }, [schoolIdsKey, viewableIds])

  const reloadData = useCallback(async () => {
    const requestId = ++latestRequest.current
    if (!selectedSchoolId || !supabaseClient) {
      setFeeItems([])
      setFeeStructures([])
      setYears([])
      setLevels([])
      setStreams([])
      setLearners([])
      setBalances([])
      setInvoiceItems([])
      setAdjustments([])
      setPayments([])
      setAllocations([])
      setReceipts([])
      setAuditHistory([])
      setIsLoadingDetails(false)
      return
    }

    setIsLoadingDetails(true)
    const schoolId = selectedSchoolId
    const results = await Promise.all([
      supabaseClient.from('fee_items')
        .select('id, code, name, description, currency_code, is_active')
        .eq('school_id', schoolId).order('name'),
      supabaseClient.from('fee_structures')
        .select('id, academic_year_id, class_level_id, class_stream_id, fee_item_id, amount, due_date, is_active')
        .eq('school_id', schoolId).order('created_at', { ascending: false }),
      supabaseClient.from('academic_years')
        .select('id, name, is_current').eq('school_id', schoolId).order('starts_on', { ascending: false }),
      supabaseClient.from('class_levels')
        .select('id, name, position').eq('school_id', schoolId).order('position'),
      supabaseClient.from('class_streams')
        .select('id, class_level_id, name').eq('school_id', schoolId).order('position'),
      supabaseClient.rpc('list_finance_learners', { p_school_id: schoolId }),
      supabaseClient.from('finance_invoice_balances')
        .select('invoice_id, invoice_number, student_id, academic_year_id, class_level_id, class_stream_id, currency_code, due_date, status, issued_at, amount_due, amount_paid, balance')
        .eq('school_id', schoolId).order('issued_at', { ascending: false }),
      supabaseClient.from('invoice_items')
        .select('id, invoice_id, fee_structure_id, description, amount')
        .eq('school_id', schoolId).order('created_at'),
      supabaseClient.from('adjustments')
        .select('id, invoice_id, adjustment_type, amount, reason, created_at')
        .eq('school_id', schoolId).order('created_at', { ascending: false }),
      supabaseClient.from('payments')
        .select('id, payment_number, student_id, amount, currency_code, method, external_reference, payer_name, status, received_at, reversal_reason')
        .eq('school_id', schoolId).order('received_at', { ascending: false }),
      supabaseClient.from('payment_allocations')
        .select('id, payment_id, invoice_id, amount, allocated_at')
        .eq('school_id', schoolId).order('allocated_at', { ascending: false }),
      supabaseClient.from('receipts')
        .select('id, payment_id, receipt_number, payer_name, amount, currency_code, issued_at')
        .eq('school_id', schoolId).order('issued_at', { ascending: false }),
      supabaseClient.from('finance_audit_history')
        .select('id, action, entity_type, entity_id, metadata, created_at')
        .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(100),
    ])
    if (requestId !== latestRequest.current) return
    const failed = results.find((result) => result.error)
    if (failed) {
      setError(messageFor(failed.error, 'Unable to load finance records'))
      setIsLoadingDetails(false)
      return
    }

    const [
      feeItemResult,
      structureResult,
      yearResult,
      levelResult,
      streamResult,
      learnerResult,
      balanceResult,
      invoiceItemResult,
      adjustmentResult,
      paymentResult,
      allocationResult,
      receiptResult,
      auditResult,
    ] = results
    setFeeItems(feeItemResult.data)
    setFeeStructures(structureResult.data)
    setYears(yearResult.data)
    setLevels(levelResult.data)
    setStreams(streamResult.data)
    setLearners(learnerResult.data)
    setBalances(balanceResult.data)
    setInvoiceItems(invoiceItemResult.data)
    setAdjustments(adjustmentResult.data)
    setPayments(paymentResult.data)
    setAllocations(allocationResult.data)
    setReceipts(receiptResult.data)
    setAuditHistory(auditResult.data)
    setInvoiceDraft((current) => ({
      ...current,
      academic_year_id: yearResult.data.some((year) => year.id === current.academic_year_id)
        ? current.academic_year_id
        : yearResult.data.find((year) => year.is_current)?.id || yearResult.data[0]?.id || '',
      class_level_id: levelResult.data.some((level) => level.id === current.class_level_id)
        ? current.class_level_id
        : levelResult.data[0]?.id || '',
    }))
    setFeeStructureDraft((current) => ({
      ...current,
      academic_year_id: yearResult.data.some((year) => year.id === current.academic_year_id)
        ? current.academic_year_id
        : yearResult.data.find((year) => year.is_current)?.id || yearResult.data[0]?.id || '',
      class_level_id: levelResult.data.some((level) => level.id === current.class_level_id)
        ? current.class_level_id
        : levelResult.data[0]?.id || '',
    }))
    setError('')
    setIsLoadingDetails(false)
  }, [selectedSchoolId])

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(reloadData)
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load records.')
          setIsLoadingDetails(false)
        }
      })
    return () => {
      active = false
      latestRequest.current += 1
    }
  }, [reloadData, reloadKey])

  async function runAction(action, successMessage) {
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      await action()
      setNotice(successMessage)
      setReloadKey((value) => value + 1)
    } catch (actionError) {
      setError(errorMessage(actionError, 'The request could not be completed.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function saveFeeItem(event) {
    event.preventDefault()
    await runAction(async () => {
      const payload = {
        code: feeItemDraft.code.trim(),
        name: feeItemDraft.name.trim(),
        description: feeItemDraft.description.trim() || null,
        currency_code: feeItemDraft.currency_code.trim().toUpperCase(),
      }
      const request = editingFeeItemId
        ? supabaseClient.from('fee_items').update(payload)
          .eq('school_id', selectedSchoolId).eq('id', editingFeeItemId)
        : supabaseClient.from('fee_items').insert({ ...payload, school_id: selectedSchoolId })
      const { error: requestError } = await request
      if (requestError) throw requestError
      setFeeItemDraft(emptyFeeItem)
      setEditingFeeItemId('')
    }, editingFeeItemId ? 'Fee item updated.' : 'Fee item saved.')
  }

  async function saveFeeStructure(event) {
    event.preventDefault()
    await runAction(async () => {
      const payload = {
        amount: Number(feeStructureDraft.amount),
        due_date: feeStructureDraft.due_date || null,
      }
      const request = editingFeeStructureId
        ? supabaseClient.from('fee_structures').update(payload)
          .eq('school_id', selectedSchoolId).eq('id', editingFeeStructureId)
        : supabaseClient.from('fee_structures').insert({
          ...payload,
          school_id: selectedSchoolId,
          academic_year_id: feeStructureDraft.academic_year_id,
          class_level_id: feeStructureDraft.class_level_id,
          class_stream_id: feeStructureDraft.class_stream_id || null,
          fee_item_id: feeStructureDraft.fee_item_id,
        })
      const { error: requestError } = await request
      if (requestError) throw requestError
      setFeeStructureDraft((current) => ({ ...emptyFeeStructure, academic_year_id: current.academic_year_id, class_level_id: current.class_level_id }))
      setEditingFeeStructureId('')
    }, editingFeeStructureId ? 'Fee structure updated.' : 'Fee structure saved.')
  }

  async function setFeeItemActive(item) {
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('fee_items')
        .update({ is_active: !item.is_active })
        .eq('school_id', selectedSchoolId).eq('id', item.id)
      if (requestError) throw requestError
    }, `Fee item ${item.is_active ? 'deactivated' : 'activated'}.`)
  }

  async function setFeeStructureActive(structure) {
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.from('fee_structures')
        .update({ is_active: !structure.is_active })
        .eq('school_id', selectedSchoolId).eq('id', structure.id)
      if (requestError) throw requestError
    }, `Fee structure ${structure.is_active ? 'deactivated' : 'activated'}.`)
  }

  async function issueInvoices(event) {
    event.preventDefault()
    if (selectedStructureIds.length === 0) {
      setError('Select at least one fee structure before issuing invoices.')
      return
    }
    await runAction(async () => {
      const { data, error: requestError } = await supabaseClient.rpc('issue_fee_invoices', {
        p_school_id: selectedSchoolId,
        p_academic_year_id: invoiceDraft.academic_year_id,
        p_class_level_id: invoiceDraft.class_level_id,
        p_class_stream_id: invoiceDraft.class_stream_id || null,
        p_due_date: invoiceDraft.due_date || null,
        p_fee_structure_ids: selectedStructureIds,
        p_student_ids: invoiceDraft.student_id ? [invoiceDraft.student_id] : null,
      })
      if (requestError) throw requestError
      setSelectedStructureIds([])
      setNotice(`Issued ${data.length} invoice${data.length === 1 ? '' : 's'}.`)
    }, 'Invoices issued.')
  }

  async function recordPayment(event) {
    event.preventDefault()
    const selectedInvoice = balanceByInvoiceId.get(paymentDraft.invoice_id)
    const amount = Number(paymentDraft.amount)
    const allocatedAmount = Number(paymentDraft.allocation_amount || paymentDraft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a payment amount greater than zero.')
      return
    }
    if (selectedInvoice && (
      !Number.isFinite(allocatedAmount)
      || allocatedAmount <= 0
      || allocatedAmount > amount
      || allocatedAmount > Number(selectedInvoice.balance)
    )) {
      setError(
        `The allocation must be positive and no greater than the payment amount or invoice balance (${formatMoney(selectedInvoice.balance, selectedInvoice.currency_code)}).`,
      )
      return
    }
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('record_fee_payment', {
        p_school_id: selectedSchoolId,
        p_student_id: paymentDraft.student_id,
        p_amount: amount,
        p_currency_code: paymentDraft.currency_code.trim().toUpperCase(),
        p_method: paymentDraft.method,
        p_external_reference: paymentDraft.external_reference.trim() || null,
        p_received_at: new Date().toISOString(),
        p_payer_name: paymentDraft.payer_name.trim() || null,
        p_allocations: selectedInvoice
          ? [{ invoice_id: selectedInvoice.invoice_id, amount: allocatedAmount }]
          : [],
      })
      if (requestError) throw requestError
      setPaymentDraft(emptyPaymentDraft)
    }, 'Payment recorded and receipt issued.')
  }

  async function allocatePayment(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('allocate_fee_payment', {
        p_payment_id: allocationDraft.payment_id,
        p_allocations: [{
          invoice_id: allocationDraft.invoice_id,
          amount: Number(allocationDraft.amount),
        }],
      })
      if (requestError) throw requestError
      setAllocationDraft({ payment_id: '', invoice_id: '', amount: '' })
    }, 'Payment allocation saved.')
  }

  async function postAdjustment(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('post_fee_adjustment', {
        p_school_id: selectedSchoolId,
        p_invoice_id: adjustmentDraft.invoice_id,
        p_adjustment_type: adjustmentDraft.adjustment_type,
        p_amount: Number(adjustmentDraft.amount),
        p_reason: adjustmentDraft.reason.trim(),
      })
      if (requestError) throw requestError
      setAdjustmentDraft({ invoice_id: '', adjustment_type: 'discount', amount: '', reason: '' })
    }, 'Invoice adjustment recorded.')
  }

  async function reversePayment(event) {
    event.preventDefault()
    await runAction(async () => {
      const { error: requestError } = await supabaseClient.rpc('reverse_fee_payment', {
        p_payment_id: reversalDraft.payment_id,
        p_reason: reversalDraft.reason.trim(),
      })
      if (requestError) throw requestError
      setReversalDraft({ payment_id: '', reason: '' })
    }, 'Payment reversed; its allocations no longer reduce invoice balances.')
  }

  function setDraft(setter, draft, event) {
    setter({ ...draft, [event.target.name]: event.target.value })
  }

  const invoiceClassStreams = streams.filter(
    (stream) => stream.class_level_id === invoiceDraft.class_level_id,
  )
  const structureClassStreams = streams.filter(
    (stream) => stream.class_level_id === feeStructureDraft.class_level_id,
  )
  const invoiceStructures = feeStructures.filter((structure) =>
    structure.is_active
      && structure.academic_year_id === invoiceDraft.academic_year_id
      && structure.class_level_id === invoiceDraft.class_level_id
      && (!structure.class_stream_id
        || structure.class_stream_id === invoiceDraft.class_stream_id),
  )
  const invoiceLearners = [...new Map(
    learners
      .filter((learner) =>
        learner.student_status === 'active'
        && learner.academic_year_id === invoiceDraft.academic_year_id
        && learner.class_level_id === invoiceDraft.class_level_id
        && learner.enrollment_status === 'enrolled'
        && (!invoiceDraft.class_stream_id || learner.class_stream_id === invoiceDraft.class_stream_id),
      )
      .map((learner) => [learner.student_id, learner]),
  ).values()]
  const paymentLearners = [...new Map(
    learners.map((learner) => [learner.student_id, learner]),
  ).values()]
  const paymentInvoices = balances.filter((invoice) =>
    invoice.student_id === paymentDraft.student_id
      && Number(invoice.balance) > 0
      && invoice.status === 'issued',
  )
  const selectedPayment = payments.find((payment) => payment.id === allocationDraft.payment_id)
  const availablePayments = payments.filter((payment) =>
    payment.status === 'posted'
      && Number(payment.amount) > (allocationsByPaymentId.get(payment.id) || 0),
  )
  const allocationInvoices = selectedPayment
    ? balances.filter((invoice) =>
      invoice.student_id === selectedPayment.student_id
        && invoice.currency_code === selectedPayment.currency_code
        && Number(invoice.balance) > 0,
    )
    : []

  const feeItemById = new Map(feeItems.map((item) => [item.id, item]))
  const levelById = new Map(levels.map((level) => [level.id, level]))
  const streamById = new Map(streams.map((stream) => [stream.id, stream]))
  const yearById = new Map(years.map((year) => [year.id, year]))
  const paymentById = new Map(payments.map((payment) => [payment.id, payment]))
  const receiptByPaymentId = new Map(receipts.map((receipt) => [receipt.payment_id, receipt]))
  const invoiceItemsByInvoice = new Map()
  for (const item of invoiceItems) {
    invoiceItemsByInvoice.set(
      item.invoice_id,
      [...(invoiceItemsByInvoice.get(item.invoice_id) || []), item],
    )
  }

  const feeItemRows = feeItems.map((item) => ({
    ...item,
    status: item.is_active ? 'Active' : 'Inactive',
  }))
  const feeStructureRows = feeStructures.map((structure) => ({
    ...structure,
    year: yearById.get(structure.academic_year_id)?.name || '—',
    className: levelById.get(structure.class_level_id)?.name || '—',
    streamName: structure.class_stream_id
      ? streamById.get(structure.class_stream_id)?.name || '—'
      : 'All streams',
    feeName: feeItemById.get(structure.fee_item_id)?.name || '—',
    currencyCode: feeItemById.get(structure.fee_item_id)?.currency_code || '',
    status: structure.is_active ? 'Active' : 'Inactive',
  }))
  const invoiceRows = balances.map((invoice) => ({
    ...invoice,
    learner: studentById.get(invoice.student_id)?.student_name || invoice.student_id,
    lines: (invoiceItemsByInvoice.get(invoice.invoice_id) || [])
      .map((item) => item.description).join(', '),
  }))
  const paymentRows = payments.map((payment) => ({
    ...payment,
    learner: studentById.get(payment.student_id)?.student_name || payment.student_id,
    allocated: allocationsByPaymentId.get(payment.id) || 0,
    receipt: receiptByPaymentId.get(payment.id)?.receipt_number || '—',
  }))
  const receiptRows = receipts.map((receipt) => ({
    ...receipt,
    paymentNumber: paymentById.get(receipt.payment_id)?.payment_number || '—',
    learner: studentById.get(paymentById.get(receipt.payment_id)?.student_id)?.student_name || '—',
  }))
  const allocationRows = allocations.map((allocation) => ({
    ...allocation,
    invoiceNumber: balanceByInvoiceId.get(allocation.invoice_id)?.invoice_number || '—',
    paymentNumber: paymentById.get(allocation.payment_id)?.payment_number || '—',
    learner: studentById.get(paymentById.get(allocation.payment_id)?.student_id)?.student_name || '—',
  }))
  const selectedSchool = schools.find((school) => school.id === selectedSchoolId)

  const schoolOptions = schools.map((school) => ({ value: school.id, label: school.name }))
  const yearOptions = [
    { value: '', label: 'Select an academic year' },
    ...years.map((year) => ({ value: year.id, label: year.name })),
  ]
  const levelOptions = [
    { value: '', label: 'Select a class' },
    ...levels.map((level) => ({ value: level.id, label: level.name })),
  ]

  return (
    <div className="fees-payments">
      <div className="finance-heading">
        <div>
          <h2>Fees and payments</h2>
          <p>Manage school charges, learner invoices, receipts and payment balances.</p>
        </div>
        <SelectField
          id="finance-school"
          label="School"
          value={selectedSchoolId}
          options={schoolOptions}
          onChange={(event) => setSelectedSchoolId(event.target.value)}
          disabled={isLoadingSchools || schools.length === 0}
        />
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      {isLoadingSchools ? (
        <LoadingState message="Loading finance permissions" />
      ) : schools.length === 0 ? (
        <Card className="finance-panel">
          <p>No school is available with your finance permissions.</p>
        </Card>
      ) : isLoadingDetails ? (
        <LoadingState message={`Loading finance records for ${selectedSchool?.name || 'school'}`} />
      ) : (
        <Tabs
          label="Finance sections"
          selectedId={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: 'fees',
              label: 'Fees',
              panel: (
                <div className="finance-panel-grid">
                  <Card className="finance-panel">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Fee items</h3>
                        <p>Reusable charges and their currency.</p>
                      </div>
                    </div>
                    {canManage && (
                      <form className="finance-form" onSubmit={saveFeeItem}>
                        <Field id="fee-code" name="code" label="Code" value={feeItemDraft.code} onChange={(event) => setDraft(setFeeItemDraft, feeItemDraft, event)} required maxLength={40} />
                        <Field id="fee-name" name="name" label="Name" value={feeItemDraft.name} onChange={(event) => setDraft(setFeeItemDraft, feeItemDraft, event)} required maxLength={120} />
                        <Field id="fee-currency" name="currency_code" label="Currency code" value={feeItemDraft.currency_code} onChange={(event) => setDraft(setFeeItemDraft, feeItemDraft, event)} required maxLength={3} pattern="[A-Za-z]{3}" hint="Three-letter ISO code, for example GHS." />
                        <Field id="fee-description" name="description" label="Description" value={feeItemDraft.description} onChange={(event) => setDraft(setFeeItemDraft, feeItemDraft, event)} maxLength={2000} />
                        <div className="finance-form-actions">
                          <Button type="submit" busy={isSaving}>{editingFeeItemId ? 'Save fee item' : 'Add fee item'}</Button>
                          {editingFeeItemId && <Button variant="quiet" onClick={() => { setEditingFeeItemId(''); setFeeItemDraft(emptyFeeItem) }}>Cancel edit</Button>}
                        </div>
                      </form>
                    )}
                    <DataTable
                      caption="Fee items"
                      columns={[
                        { key: 'code', label: 'Code' },
                        { key: 'name', label: 'Fee item' },
                        { key: 'currency_code', label: 'Currency' },
                        { key: 'status', label: 'Status', render: (row) => (
                          <div className="finance-row-actions">
                            <Badge tone={row.is_active ? 'success' : 'neutral'}>{row.status}</Badge>
                            {canManage && (
                              <>
                                <Button variant="quiet" onClick={() => { setFeeItemDraft({ code: row.code, name: row.name, description: row.description || '', currency_code: row.currency_code }); setEditingFeeItemId(row.id) }}>Edit</Button>
                                <Button variant="quiet" disabled={isSaving} onClick={() => setFeeItemActive(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</Button>
                              </>
                            )}
                          </div>
                        ) },
                      ]}
                      rows={feeItemRows}
                      emptyMessage="No fee items have been added."
                    />
                  </Card>

                  <Card className="finance-panel">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Fee structures</h3>
                        <p>Set class or stream charges for an academic year.</p>
                      </div>
                    </div>
                    {canManage && (
                      <form className="finance-form" onSubmit={saveFeeStructure}>
                        <SelectField id="structure-year" name="academic_year_id" label="Academic year" value={feeStructureDraft.academic_year_id} onChange={(event) => setDraft(setFeeStructureDraft, feeStructureDraft, event)} options={yearOptions} required />
                        <SelectField id="structure-class" name="class_level_id" label="Class" value={feeStructureDraft.class_level_id} onChange={(event) => setFeeStructureDraft({ ...feeStructureDraft, class_level_id: event.target.value, class_stream_id: '' })} options={levelOptions} required />
                        <SelectField id="structure-stream" name="class_stream_id" label="Stream" value={feeStructureDraft.class_stream_id} onChange={(event) => setDraft(setFeeStructureDraft, feeStructureDraft, event)} options={[{ value: '', label: 'All streams' }, ...structureClassStreams.map((stream) => ({ value: stream.id, label: stream.name }))]} />
                        <SelectField id="structure-item" name="fee_item_id" label="Fee item" value={feeStructureDraft.fee_item_id} onChange={(event) => setDraft(setFeeStructureDraft, feeStructureDraft, event)} options={[{ value: '', label: 'Select a fee item' }, ...feeItems.filter((item) => item.is_active).map((item) => ({ value: item.id, label: `${item.name} (${item.currency_code})` }))]} required />
                        <Field id="structure-amount" name="amount" label="Amount" type="number" min="0.01" step="0.01" value={feeStructureDraft.amount} onChange={(event) => setDraft(setFeeStructureDraft, feeStructureDraft, event)} required />
                        <Field id="structure-due-date" name="due_date" label="Due date" type="date" value={feeStructureDraft.due_date} onChange={(event) => setDraft(setFeeStructureDraft, feeStructureDraft, event)} />
                        <div className="finance-form-actions">
                          <Button type="submit" busy={isSaving} disabled={feeItems.length === 0 || years.length === 0 || levels.length === 0}>{editingFeeStructureId ? 'Save structure' : 'Add fee structure'}</Button>
                          {editingFeeStructureId && <Button variant="quiet" onClick={() => { setEditingFeeStructureId(''); setFeeStructureDraft(emptyFeeStructure) }}>Cancel edit</Button>}
                        </div>
                      </form>
                    )}
                    <DataTable
                      caption="Fee structures"
                      columns={[
                        { key: 'year', label: 'Year' },
                        { key: 'className', label: 'Class' },
                        { key: 'streamName', label: 'Stream' },
                        { key: 'feeName', label: 'Fee item' },
                        { key: 'amount', label: 'Amount', render: (row) => formatMoney(row.amount, row.currencyCode) },
                        { key: 'due_date', label: 'Due date', render: (row) => row.due_date || '—' },
                        { key: 'status', label: 'Actions', render: (row) => (
                          <div className="finance-row-actions">
                            <Badge tone={row.is_active ? 'success' : 'neutral'}>{row.status}</Badge>
                            {canManage && (
                              <>
                                <Button variant="quiet" onClick={() => {
                                  setFeeStructureDraft({
                                    ...emptyFeeStructure,
                                    academic_year_id: row.academic_year_id,
                                    class_level_id: row.class_level_id,
                                    class_stream_id: row.class_stream_id || '',
                                    fee_item_id: row.fee_item_id,
                                    amount: String(row.amount),
                                    due_date: row.due_date || '',
                                  })
                                  setEditingFeeStructureId(row.id)
                                }}>Edit amount</Button>
                                <Button variant="quiet" disabled={isSaving} onClick={() => setFeeStructureActive(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</Button>
                              </>
                            )}
                          </div>
                        ) },
                      ]}
                      rows={feeStructureRows}
                      emptyMessage="No fee structures have been added."
                    />
                  </Card>
                </div>
              ),
            },
            {
              id: 'invoices',
              label: 'Invoices and balances',
              panel: (
                <div className="finance-panel-grid">
                  {canManage && (
                    <Card className="finance-panel">
                      <div className="finance-section-heading">
                        <div>
                          <h3>Issue learner or group invoices</h3>
                          <p>Charges are snapshotted and cannot be silently edited after issue.</p>
                        </div>
                      </div>
                      <form className="finance-form" onSubmit={issueInvoices}>
                        <SelectField id="invoice-year" name="academic_year_id" label="Academic year" value={invoiceDraft.academic_year_id} onChange={(event) => { setInvoiceDraft({ ...invoiceDraft, academic_year_id: event.target.value, student_id: '' }); setSelectedStructureIds([]) }} options={yearOptions} required />
                        <SelectField id="invoice-class" name="class_level_id" label="Class" value={invoiceDraft.class_level_id} onChange={(event) => { setInvoiceDraft({ ...invoiceDraft, class_level_id: event.target.value, class_stream_id: '', student_id: '' }); setSelectedStructureIds([]) }} options={levelOptions} required />
                        <SelectField id="invoice-stream" name="class_stream_id" label="Stream" value={invoiceDraft.class_stream_id} onChange={(event) => { setInvoiceDraft({ ...invoiceDraft, class_stream_id: event.target.value, student_id: '' }); setSelectedStructureIds([]) }} options={[{ value: '', label: 'All streams / class-wide fees' }, ...invoiceClassStreams.map((stream) => ({ value: stream.id, label: stream.name }))]} />
                        <SelectField id="invoice-student" name="student_id" label="Learner (optional)" value={invoiceDraft.student_id} onChange={(event) => setDraft(setInvoiceDraft, invoiceDraft, event)} options={[{ value: '', label: 'All eligible learners in the selected group' }, ...invoiceLearners.map((learner) => ({ value: learner.student_id, label: `${learner.student_number} · ${learner.student_name}` }))]} />
                        <Field id="invoice-due-date" name="due_date" label="Due date" type="date" value={invoiceDraft.due_date} onChange={(event) => setDraft(setInvoiceDraft, invoiceDraft, event)} />
                        <fieldset className="finance-choice-list">
                          <legend>Fee structures</legend>
                          {invoiceStructures.length === 0
                            ? <p>No active structures match this class, year and stream.</p>
                            : invoiceStructures.map((structure) => {
                              const item = feeItemById.get(structure.fee_item_id)
                              return (
                                <label key={structure.id}>
                                  <input
                                    type="checkbox"
                                    checked={selectedStructureIds.includes(structure.id)}
                                    onChange={(event) => setSelectedStructureIds((current) =>
                                      event.target.checked
                                        ? [...current, structure.id]
                                        : current.filter((id) => id !== structure.id),
                                    )}
                                  />
                                  <span>{item?.name || 'Fee'} · {formatMoney(structure.amount, item?.currency_code)}</span>
                                </label>
                              )
                            })}
                        </fieldset>
                        <Button type="submit" busy={isSaving} disabled={invoiceStructures.length === 0 || invoiceLearners.length === 0}>Issue invoices</Button>
                      </form>
                    </Card>
                  )}

                  {canAdjust && (
                    <Card className="finance-panel">
                      <div className="finance-section-heading">
                        <div>
                          <h3>Discounts and adjustments</h3>
                          <p>Every adjustment requires a reason and is kept in the ledger.</p>
                        </div>
                      </div>
                      <form className="finance-form" onSubmit={postAdjustment}>
                        <SelectField id="adjustment-invoice" name="invoice_id" label="Invoice" value={adjustmentDraft.invoice_id} onChange={(event) => setDraft(setAdjustmentDraft, adjustmentDraft, event)} options={[{ value: '', label: 'Select an outstanding invoice' }, ...balances.filter((invoice) => Number(invoice.balance) > 0).map((invoice) => ({ value: invoice.invoice_id, label: `${invoice.invoice_number} · ${studentById.get(invoice.student_id)?.student_name || 'Learner'} · ${formatMoney(invoice.balance, invoice.currency_code)}` }))]} required />
                        <SelectField id="adjustment-type" name="adjustment_type" label="Adjustment type" value={adjustmentDraft.adjustment_type} onChange={(event) => setDraft(setAdjustmentDraft, adjustmentDraft, event)} options={[{ value: 'discount', label: 'Discount' }, { value: 'credit', label: 'Credit' }, { value: 'debit', label: 'Debit / additional charge' }]} />
                        <Field id="adjustment-amount" name="amount" label="Amount" type="number" min="0.01" step="0.01" value={adjustmentDraft.amount} onChange={(event) => setDraft(setAdjustmentDraft, adjustmentDraft, event)} required />
                        <Field id="adjustment-reason" name="reason" label="Reason" value={adjustmentDraft.reason} onChange={(event) => setDraft(setAdjustmentDraft, adjustmentDraft, event)} maxLength={2000} required />
                        <Button type="submit" busy={isSaving}>Post adjustment</Button>
                      </form>
                    </Card>
                  )}

                  <Card className="finance-panel finance-panel--wide">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Balances</h3>
                        <p>Outstanding balances exclude allocations from reversed payments.</p>
                      </div>
                    </div>
                    <DataTable
                      caption="Invoices and balances"
                      columns={[
                        { key: 'invoice_number', label: 'Invoice' },
                        { key: 'learner', label: 'Learner' },
                        { key: 'lines', label: 'Fee items' },
                        { key: 'amount_due', label: 'Due', render: (row) => formatMoney(row.amount_due, row.currency_code) },
                        { key: 'amount_paid', label: 'Allocated', render: (row) => formatMoney(row.amount_paid, row.currency_code) },
                        { key: 'balance', label: 'Balance', render: (row) => <strong>{formatMoney(row.balance, row.currency_code)}</strong> },
                        { key: 'due_date', label: 'Due date', render: (row) => row.due_date || '—' },
                      ]}
                      rows={invoiceRows}
                      emptyMessage="No invoices have been issued."
                    />
                  </Card>
                  <Card className="finance-panel finance-panel--wide">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Invoice adjustments</h3>
                        <p>Posted discounts, credits and additional charges.</p>
                      </div>
                    </div>
                    <DataTable
                      caption="Invoice adjustments"
                      columns={[
                        { key: 'invoice_id', label: 'Invoice', render: (row) => balanceByInvoiceId.get(row.invoice_id)?.invoice_number || '—' },
                        { key: 'adjustment_type', label: 'Type' },
                        { key: 'amount', label: 'Amount', render: (row) => formatMoney(row.amount, balanceByInvoiceId.get(row.invoice_id)?.currency_code) },
                        { key: 'reason', label: 'Reason' },
                        { key: 'created_at', label: 'Posted', render: (row) => new Date(row.created_at).toLocaleString() },
                      ]}
                      rows={adjustments}
                      emptyMessage="No invoice adjustments have been posted."
                    />
                  </Card>
                </div>
              ),
            },
            {
              id: 'payments',
              label: 'Payments and allocations',
              panel: (
                <div className="finance-panel-grid">
                  {canManage && (
                    <Card className="finance-panel">
                      <div className="finance-section-heading">
                        <div>
                          <h3>Record payment</h3>
                          <p>Cash, bank, cheque and Mobile Money are supported.</p>
                        </div>
                      </div>
                      <form className="finance-form" onSubmit={recordPayment}>
                        <SelectField id="payment-student" name="student_id" label="Learner" value={paymentDraft.student_id} onChange={(event) => setPaymentDraft({ ...paymentDraft, student_id: event.target.value, invoice_id: '', currency_code: '', allocation_amount: '' })} options={[{ value: '', label: 'Select a learner' }, ...paymentLearners.map((learner) => ({ value: learner.student_id, label: `${learner.student_number} · ${learner.student_name}` }))]} required />
                        <SelectField id="payment-invoice" name="invoice_id" label="Allocate to invoice (optional)" value={paymentDraft.invoice_id} onChange={(event) => {
                          const invoice = balanceByInvoiceId.get(event.target.value)
                          setPaymentDraft({
                            ...paymentDraft,
                            invoice_id: event.target.value,
                            currency_code: invoice?.currency_code || paymentDraft.currency_code,
                            allocation_amount: invoice ? paymentDraft.amount : '',
                          })
                        }} options={[{ value: '', label: 'Record as unallocated payment' }, ...paymentInvoices.map((invoice) => ({ value: invoice.invoice_id, label: `${invoice.invoice_number} · ${formatMoney(invoice.balance, invoice.currency_code)}` }))]} />
                        <Field id="payment-amount" name="amount" label="Payment amount" type="number" min="0.01" step="0.01" value={paymentDraft.amount} onChange={(event) => setPaymentDraft({
                          ...paymentDraft,
                          amount: event.target.value,
                          allocation_amount: paymentDraft.invoice_id ? event.target.value : paymentDraft.allocation_amount,
                        })} required />
                        {paymentDraft.invoice_id && (
                          <Field id="payment-allocation-amount" name="allocation_amount" label="Amount to allocate" type="number" min="0.01" max={paymentDraft.amount || undefined} step="0.01" value={paymentDraft.allocation_amount} onChange={(event) => setDraft(setPaymentDraft, paymentDraft, event)} required />
                        )}
                        {!paymentDraft.invoice_id && <Field id="payment-currency" name="currency_code" label="Currency code" value={paymentDraft.currency_code} onChange={(event) => setDraft(setPaymentDraft, paymentDraft, event)} required maxLength={3} pattern="[A-Za-z]{3}" />}
                        <SelectField id="payment-method" name="method" label="Payment method" value={paymentDraft.method} onChange={(event) => setDraft(setPaymentDraft, paymentDraft, event)} options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'cheque', label: 'Cheque' }, { value: 'mobile_money', label: 'Mobile Money' }]} />
                        <Field id="payment-reference" name="external_reference" label="Bank / cheque / Mobile Money reference" value={paymentDraft.external_reference} onChange={(event) => setDraft(setPaymentDraft, paymentDraft, event)} maxLength={200} required={paymentDraft.method !== 'cash'} />
                        <Field id="payment-payer" name="payer_name" label="Payer name (optional)" value={paymentDraft.payer_name} onChange={(event) => setDraft(setPaymentDraft, paymentDraft, event)} maxLength={160} />
                        <Button type="submit" busy={isSaving} disabled={paymentLearners.length === 0}>Record payment and issue receipt</Button>
                      </form>
                    </Card>
                  )}

                  {canManage && (
                    <Card className="finance-panel">
                      <div className="finance-section-heading">
                        <div>
                          <h3>Allocate an unallocated payment</h3>
                          <p>Allocations are atomic and cannot exceed the payment or invoice balance.</p>
                        </div>
                      </div>
                      <form className="finance-form" onSubmit={allocatePayment}>
                        <SelectField id="allocation-payment" name="payment_id" label="Payment" value={allocationDraft.payment_id} onChange={(event) => setAllocationDraft({ payment_id: event.target.value, invoice_id: '', amount: '' })} options={[{ value: '', label: 'Select an unallocated payment' }, ...availablePayments.map((payment) => ({ value: payment.id, label: `${payment.payment_number} · ${studentById.get(payment.student_id)?.student_name || 'Learner'} · ${formatMoney(Number(payment.amount) - (allocationsByPaymentId.get(payment.id) || 0), payment.currency_code)} available` }))]} required />
                        <SelectField id="allocation-invoice" name="invoice_id" label="Outstanding invoice" value={allocationDraft.invoice_id} onChange={(event) => setDraft(setAllocationDraft, allocationDraft, event)} options={[{ value: '', label: 'Select an invoice' }, ...allocationInvoices.map((invoice) => ({ value: invoice.invoice_id, label: `${invoice.invoice_number} · ${formatMoney(invoice.balance, invoice.currency_code)}` }))]} required />
                        <Field id="allocation-amount" name="amount" label="Amount to allocate" type="number" min="0.01" step="0.01" value={allocationDraft.amount} onChange={(event) => setDraft(setAllocationDraft, allocationDraft, event)} required />
                        <Button type="submit" busy={isSaving} disabled={!allocationDraft.payment_id || !allocationDraft.invoice_id}>Allocate payment</Button>
                      </form>
                    </Card>
                  )}

                  <Card className="finance-panel finance-panel--wide">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Payments</h3>
                        <p>Payment references and receipt numbers are immutable; reversal requires separate authorization.</p>
                      </div>
                    </div>
                    <DataTable
                      caption="Payments"
                      columns={[
                        { key: 'payment_number', label: 'Payment' },
                        { key: 'learner', label: 'Learner' },
                        { key: 'received_at', label: 'Received', render: (row) => new Date(row.received_at).toLocaleString() },
                        { key: 'method', label: 'Method', render: (row) => row.method === 'mobile_money' ? 'Mobile Money' : row.method },
                        { key: 'amount', label: 'Amount', render: (row) => formatMoney(row.amount, row.currency_code) },
                        { key: 'allocated', label: 'Allocated', render: (row) => formatMoney(row.allocated, row.currency_code) },
                        { key: 'receipt', label: 'Receipt' },
                        { key: 'status', label: 'Status', render: (row) => <Badge tone={row.status === 'posted' ? 'success' : 'warning'}>{row.status}</Badge> },
                        {
                          key: 'reversal',
                          label: 'Reversal',
                          render: (row) => row.status !== 'posted' || !canReverse ? '—' : reversalDraft.payment_id === row.id ? (
                            <form className="finance-reversal-form" onSubmit={reversePayment}>
                              <Field id={`reversal-reason-${row.id}`} name="reason" label="Reason" value={reversalDraft.reason} onChange={(event) => setDraft(setReversalDraft, reversalDraft, event)} required maxLength={2000} />
                              <Button type="submit" variant="danger" busy={isSaving}>Confirm</Button>
                              <Button variant="quiet" onClick={() => setReversalDraft({ payment_id: '', reason: '' })}>Cancel</Button>
                            </form>
                          ) : (
                            <Button variant="danger" onClick={() => setReversalDraft({ payment_id: row.id, reason: '' })}>Reverse</Button>
                          ),
                        },
                      ]}
                      rows={paymentRows}
                      emptyMessage="No payments have been recorded."
                    />
                  </Card>
                  <Card className="finance-panel finance-panel--wide">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Payment allocations</h3>
                        <p>Posted ledger entries remain visible after a payment reversal.</p>
                      </div>
                    </div>
                    <DataTable
                      caption="Payment allocations"
                      columns={[
                        { key: 'paymentNumber', label: 'Payment' },
                        { key: 'invoiceNumber', label: 'Invoice' },
                        { key: 'learner', label: 'Learner' },
                        { key: 'amount', label: 'Allocated', render: (row) => formatMoney(row.amount, balanceByInvoiceId.get(row.invoice_id)?.currency_code || paymentById.get(row.payment_id)?.currency_code) },
                        { key: 'allocated_at', label: 'Date', render: (row) => new Date(row.allocated_at).toLocaleString() },
                      ]}
                      rows={allocationRows}
                      emptyMessage="No payment allocations have been posted."
                    />
                  </Card>
                </div>
              ),
            },
            {
              id: 'receipts',
              label: 'Receipts and history',
              panel: (
                <div className="finance-panel-grid">
                  <Card className="finance-panel finance-panel--wide">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Receipts</h3>
                        <p>Receipt references are generated when a payment is recorded.</p>
                      </div>
                    </div>
                    <DataTable
                      caption="Receipts"
                      columns={[
                        { key: 'receipt_number', label: 'Receipt' },
                        { key: 'paymentNumber', label: 'Payment' },
                        { key: 'learner', label: 'Learner' },
                        { key: 'payer_name', label: 'Payer', render: (row) => row.payer_name || '—' },
                        { key: 'amount', label: 'Amount', render: (row) => formatMoney(row.amount, row.currency_code) },
                        { key: 'issued_at', label: 'Issued', render: (row) => new Date(row.issued_at).toLocaleString() },
                      ]}
                      rows={receiptRows}
                      emptyMessage="No receipts have been issued."
                    />
                  </Card>
                  <Card className="finance-panel finance-panel--wide">
                    <div className="finance-section-heading">
                      <div>
                        <h3>Finance audit history</h3>
                        <p>Recent fee, invoice, adjustment, allocation and reversal events.</p>
                      </div>
                    </div>
                    <DataTable
                      caption="Finance audit history"
                      columns={[
                        { key: 'created_at', label: 'Date', render: (row) => new Date(row.created_at).toLocaleString() },
                        { key: 'action', label: 'Action' },
                        { key: 'entity_type', label: 'Record type' },
                        { key: 'entity_id', label: 'Record ID' },
                        { key: 'metadata', label: 'Details', render: (row) => {
                          const metadata = row.metadata || {}
                          return [
                            metadata.invoice_number,
                            metadata.payment_number,
                            metadata.receipt_number,
                            metadata.reason,
                            metadata.amount ? String(metadata.amount) : '',
                          ].filter(Boolean).join(' · ') || '—'
                        } },
                      ]}
                      rows={auditHistory}
                      emptyMessage="No finance audit events have been recorded."
                    />
                  </Card>
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  )
}

export default FeesPayments
