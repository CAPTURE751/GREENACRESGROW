import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Info } from "lucide-react";
import { useSales } from "@/hooks/useSales";
import { usePurchases } from "@/hooks/usePurchases";
import { useCapitalInjections } from "@/hooks/useCapitalInjections";
import { useCrops } from "@/hooks/useCrops";
import { isActiveCropForTransaction } from "@/lib/crop-lifecycle";
import { useLivestock } from "@/hooks/useLivestock";
import { useVentureBudgets } from "@/hooks/useVentureBudgets";
import { useAuth } from "@/contexts/AuthContext";
import { canManagePaymentStatus } from "@/lib/payment-status-access";
import { ensureCategories } from "@/lib/budget-categories";
import { activitiesForExpenseCategory, CROP_EXPENSE_CATEGORIES, OTHER_EXPENSE_CATEGORIES } from "@/lib/crop-expense-taxonomy";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface TransactionFormProps {
  onClose: () => void;
  editMode?: boolean;
  editType?: 'income' | 'expense' | 'capital_injection';
  editData?: any;
}

export function TransactionForm({ onClose, editMode, editType, editData }: TransactionFormProps) {
  const { profile } = useAuth();
  const canEditPaymentStatus = canManagePaymentStatus(profile?.role);
  const [transactionType, setTransactionType] = useState<'income' | 'expense' | 'capital_injection'>(editType || 'income');
  const [linkedModule, setLinkedModule] = useState<'none' | 'crop' | 'livestock' | 'budget'>(editData?.linked_module || 'none');
  const [linkedRecordId, setLinkedRecordId] = useState<string>(editData?.linked_record_id || '');
  const [linkedBudgetCat, setLinkedBudgetCat] = useState<string>('');
  const [linkedBudgetItem, setLinkedBudgetItem] = useState<string>('');
  const [cropBudgetId, setCropBudgetId] = useState<string>('');
  const [cropBudgetCat, setCropBudgetCat] = useState<string>('');
  const [cropBudgetItem, setCropBudgetItem] = useState<string>('');
  const [formData, setFormData] = useState({
    date: editData?.date || new Date().toISOString().split('T')[0],
    notes: editData?.notes || '',
    // Sale fields
    product_name: editData?.product_name || '',
    product_type: editData?.product_type || 'crop',
    buyer: editData?.buyer || '',
    buyer_contact: editData?.buyer_contact || '',
    quantity: editData?.quantity?.toString() || '',
    unit: editData?.unit || '',
    unit_price: editData?.unit_price?.toString() || '',
    payment_status: editData?.payment_status ?? (editMode || !canEditPaymentStatus ? 'pending' : 'paid'),
    // Purchase fields
    item_name: editData?.item_name || '',
    category: editData?.category || '',
    supplier: editData?.supplier || '',
    supplier_contact: editData?.supplier_contact || '',
    received_date: editData?.received_date || '',
    // Capital injection fields
    capital_amount: editData?.amount?.toString() || '',
    capital_source: editData?.source || 'Owner',
    capital_description: editData?.description || '',
  });

  const { createSale, updateSale, isCreating: isCreatingSale, isUpdating: isUpdatingSale } = useSales();
  const { createPurchase, updatePurchase, isCreating: isCreatingPurchase, isUpdating: isUpdatingPurchase } = usePurchases();
  const { createInjection, updateInjection, isCreating: isCreatingInjection, isUpdating: isUpdatingInjection } = useCapitalInjections();
  const { crops } = useCrops();
  const activeCrops = crops.filter(isActiveCropForTransaction);
  const historicalCrop = editMode && linkedModule === 'crop'
    ? crops.find(c => c.id === linkedRecordId && !isActiveCropForTransaction(c))
    : undefined;
  const { livestock } = useLivestock();
  const { budgets } = useVentureBudgets();
  const cropBudgetCategories = ensureCategories(budgets.find((b) => b.id === cropBudgetId)?.inputs || {});
  const expenseCategoryOptions = [...CROP_EXPENSE_CATEGORIES.map((category) => category.name), ...OTHER_EXPENSE_CATEGORIES];

  const isLoading = isCreatingSale || isCreatingPurchase || isCreatingInjection || isUpdatingSale || isUpdatingPurchase || isUpdatingInjection;
  const totalAmount = Number(formData.quantity) * Number(formData.unit_price);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Auto-default quantity to 1 when only a flat amount is entered (prevents 0.00 totals)
    const qtyNum = Number(formData.quantity);
    const priceNum = Number(formData.unit_price);
    const effectiveQty =
      transactionType !== 'capital_injection' && (!qtyNum || qtyNum === 0) && priceNum > 0
        ? 1
        : qtyNum;

    if (editMode && editData?.id) {
      // UPDATE existing record
      if (transactionType === 'income') {
        updateSale({
          id: editData.id,
          updates: {
            product_name: formData.product_name,
            product_type: formData.product_type,
            buyer: formData.buyer,
            buyer_contact: formData.buyer_contact,
            quantity: effectiveQty,
            unit: formData.unit,
            unit_price: Number(formData.unit_price),
            sale_date: formData.date,
            ...(canEditPaymentStatus ? { payment_status: formData.payment_status } : {}),
            notes: formData.notes,
          },
        });
      } else if (transactionType === 'expense') {
        updatePurchase({
          id: editData.id,
          updates: {
            item_name: formData.item_name,
            category: formData.category,
            supplier: formData.supplier,
            supplier_contact: formData.supplier_contact,
            quantity: effectiveQty,
            unit: formData.unit,
            unit_cost: Number(formData.unit_price),
            purchase_date: formData.date,
            received_date: formData.received_date || undefined,
            ...(canEditPaymentStatus ? { payment_status: formData.payment_status } : {}),
            notes: formData.notes,
          },
        });
      } else if (transactionType === 'capital_injection') {
        updateInjection({
          id: editData.id,
          updates: {
            amount: Number(formData.capital_amount),
            injection_date: formData.date,
            source: formData.capital_source,
            description: formData.capital_description || undefined,
            notes: formData.notes || undefined,
          },
        });
      }
    } else {
      // CREATE new record - resolve linked record name
      let linkedData: { linked_module?: string; linked_record_id?: string; linked_record_name?: string } = linkedModule !== 'none' && linkedRecordId ? {
        linked_module: linkedModule,
        linked_record_id: linkedRecordId,
        linked_record_name: linkedModule === 'crop'
          ? crops.find(c => c.id === linkedRecordId)?.name || ''
          : linkedModule === 'budget'
            ? `${budgets.find(b => b.id === linkedRecordId)?.name || ''} › ${linkedBudgetCat} › ${linkedBudgetItem}`
            : livestock.find(l => l.id === linkedRecordId)?.type + (livestock.find(l => l.id === linkedRecordId)?.breed ? ' - ' + livestock.find(l => l.id === linkedRecordId)?.breed : '') || '',
      } : {};

      // Auto-link expenses to a budget line item when the item name matches one
      if (transactionType === 'expense' && !linkedData.linked_module) {
        const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const target = norm(formData.item_name || '');
        if (target) {
          for (const b of budgets) {
            for (const c of ensureCategories(b.inputs || {})) {
              const match = c.items.find((i) => i.name && norm(i.name) === target);
              if (match) {
                linkedData = {
                  linked_module: 'budget',
                  linked_record_id: b.id,
                  linked_record_name: `${b.name} › ${c.name} › ${match.name}`,
                };
                break;
              }
            }
            if (linkedData.linked_module) break;
          }
        }
      }

      if (transactionType === 'income') {
        createSale({
          product_name: formData.product_name,
          product_type: formData.product_type as any,
          product_id: linkedRecordId || crypto.randomUUID(),
          buyer: formData.buyer,
          buyer_contact: formData.buyer_contact,
          quantity: effectiveQty,
          unit: formData.unit,
          unit_price: Number(formData.unit_price),
          total_amount: totalAmount,
          sale_date: formData.date,
          payment_status: formData.payment_status as any,
          notes: formData.notes,
          ...linkedData,
        } as any);
      } else if (transactionType === 'expense') {
        createPurchase({
          item_name: formData.item_name,
          category: formData.category,
          supplier: formData.supplier,
          supplier_contact: formData.supplier_contact,
          quantity: effectiveQty,
          unit: formData.unit,
          unit_cost: Number(formData.unit_price),
          purchase_date: formData.date,
          received_date: formData.received_date || undefined,
          payment_status: formData.payment_status as any,
          notes: formData.notes,
          ...linkedData,
        } as any);
      } else if (transactionType === 'capital_injection') {
        createInjection({
          amount: Number(formData.capital_amount),
          injection_date: formData.date,
          source: formData.capital_source,
          description: formData.capital_description || undefined,
          notes: formData.notes || undefined,
        });
      }
    }

    onClose();
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Transaction Type */}
      <div className="space-y-2">
        <Label>Transaction Type</Label>
        <Select value={transactionType} onValueChange={(value: 'income' | 'expense' | 'capital_injection') => setTransactionType(value)} disabled={editMode}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="income">Income (Sale)</SelectItem>
            <SelectItem value="expense">Expense (Purchase)</SelectItem>
            <SelectItem value="capital_injection">Capital Injection</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Link to Module (Crop/Livestock) - only for income/expense */}
      {transactionType !== 'capital_injection' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Link to Module</Label>
            <Select value={linkedModule} onValueChange={(v: 'none' | 'crop' | 'livestock' | 'budget') => { setLinkedModule(v); setLinkedRecordId(''); setLinkedBudgetCat(''); setLinkedBudgetItem(''); setCropBudgetId(''); setCropBudgetCat(''); setCropBudgetItem(''); }} disabled={editMode}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">General (No link)</SelectItem>
                <SelectItem value="crop">Crop</SelectItem>
                <SelectItem value="livestock">Livestock</SelectItem>
                {transactionType === 'expense' && <SelectItem value="budget">Budget Item</SelectItem>}
              </SelectContent>
            </Select>
          </div>
          {linkedModule !== 'none' && linkedModule !== 'budget' && (
            <div className="space-y-2">
              <Label>Select {linkedModule === 'crop' ? 'Crop' : 'Livestock'} *</Label>
              <Select value={linkedRecordId} onValueChange={setLinkedRecordId}>
                <SelectTrigger><SelectValue placeholder={`Choose a ${linkedModule}`} /></SelectTrigger>
                <SelectContent>
                  {linkedModule === 'crop'
                    ? <>
                        {activeCrops.map(c => <SelectItem key={c.id} value={c.id}>{c.name} ({c.type})</SelectItem>)}
                        {historicalCrop && (
                          <SelectItem key={historicalCrop.id} value={historicalCrop.id} disabled>
                            {historicalCrop.name} ({historicalCrop.type}) · Historical link
                          </SelectItem>
                        )}
                      </>
                    : livestock.map(l => <SelectItem key={l.id} value={l.id}>{l.type}{l.breed ? ` - ${l.breed}` : ''}</SelectItem>)
                  }
                </SelectContent>
              </Select>
            </div>
          )}
          {linkedModule === 'budget' && (
            <div className="space-y-2">
              <Label>Select Budget *</Label>
              <Select value={linkedRecordId} onValueChange={(v) => { setLinkedRecordId(v); setLinkedBudgetCat(''); setLinkedBudgetItem(''); }}>
                <SelectTrigger><SelectValue placeholder="Choose a saved budget" /></SelectTrigger>
                <SelectContent>
                  {budgets.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      )}

      {transactionType === 'expense' && linkedModule === 'crop' && (
        <div className="space-y-3 rounded-md border p-3">
          <div>
            <Label>Saved budget line for this crop (optional)</Label>
            <p className="text-xs text-muted-foreground">Choose the planned category and item to compare this crop expense against.</p>
          </div>
          {budgets.length === 0 ? (
            <p className="text-sm text-muted-foreground">Save a budget in Budget Simulator to choose planned line items here.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Budget</Label>
                <Select value={cropBudgetId || 'none'} onValueChange={(value) => { setCropBudgetId(value === 'none' ? '' : value); setCropBudgetCat(''); setCropBudgetItem(''); }}>
                  <SelectTrigger><SelectValue placeholder="Choose a saved budget" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No budget line</SelectItem>
                    {budgets.map((budget) => <SelectItem key={budget.id} value={budget.id}>{budget.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {cropBudgetId && (
                <>
                  <div className="space-y-2">
                    <Label>Budget Category</Label>
                    <Select value={cropBudgetCat} onValueChange={(value) => { setCropBudgetCat(value); setCropBudgetItem(''); }}>
                      <SelectTrigger><SelectValue placeholder="Choose a category" /></SelectTrigger>
                      <SelectContent>{cropBudgetCategories.map((category) => <SelectItem key={category.id} value={category.name}>{category.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  {cropBudgetCat && (
                    <div className="space-y-2">
                      <Label>Budget Line Item</Label>
                      <Select value={cropBudgetItem} onValueChange={(value) => { setCropBudgetItem(value); handleInputChange('category', cropBudgetCat); handleInputChange('item_name', value); }}>
                        <SelectTrigger><SelectValue placeholder="Choose a budget item" /></SelectTrigger>
                        <SelectContent>
                          {(cropBudgetCategories.find((category) => category.name === cropBudgetCat)?.items || []).map((item) => <SelectItem key={item.id} value={item.name}>{item.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Budget category + line item pickers */}
      {transactionType === 'expense' && linkedModule === 'budget' && linkedRecordId && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Budget Category *</Label>
            <Select value={linkedBudgetCat} onValueChange={(v) => { setLinkedBudgetCat(v); setLinkedBudgetItem(''); }}>
              <SelectTrigger><SelectValue placeholder="Choose a category" /></SelectTrigger>
              <SelectContent>
                {ensureCategories(budgets.find(b => b.id === linkedRecordId)?.inputs || {}).map(c => (
                  <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {linkedBudgetCat && (
            <div className="space-y-2">
              <Label>Budget Line Item *</Label>
              <Select value={linkedBudgetItem} onValueChange={(v) => { setLinkedBudgetItem(v); handleInputChange('category', linkedBudgetCat); handleInputChange('item_name', v); }}>
                <SelectTrigger><SelectValue placeholder="Choose a line item" /></SelectTrigger>
                <SelectContent>
                  {(ensureCategories(budgets.find(b => b.id === linkedRecordId)?.inputs || {}).find(c => c.name === linkedBudgetCat)?.items || []).map(i => (
                    <SelectItem key={i.id} value={i.name}>{i.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      )}

      {/* Capital Injection Info Banner */}
      {transactionType === 'capital_injection' && (
        <Alert className="border-blue-200 bg-blue-50">
          <Info className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-blue-800">
            <strong>Owner funds added to the business.</strong> This increases the farm's Cash/Bank balance and is recorded under Owner's Equity / Capital Account. It is <em>not</em> treated as revenue.
          </AlertDescription>
        </Alert>
      )}

      {/* Dynamic Form Fields */}
      <div key={transactionType} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {transactionType === 'capital_injection' ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="capital_amount">Amount *</Label>
              <Input id="capital_amount" type="number" value={formData.capital_amount} onChange={(e) => handleInputChange('capital_amount', e.target.value)} placeholder="0.00" required min="0.01" step="0.01" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="capital_source">Source</Label>
              <Select value={formData.capital_source} onValueChange={(value) => handleInputChange('capital_source', value)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Owner">Owner</SelectItem>
                  <SelectItem value="Partner">Partner</SelectItem>
                  <SelectItem value="Investor">Investor</SelectItem>
                  <SelectItem value="Loan">Loan Disbursement</SelectItem>
                  <SelectItem value="Grant">Grant / Subsidy</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="capital_description">Description</Label>
              <Input id="capital_description" value={formData.capital_description} onChange={(e) => handleInputChange('capital_description', e.target.value)} placeholder="e.g., Initial farm capital, Additional working capital" />
            </div>
          </>
        ) : transactionType === 'income' ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="product_name">Product Name *</Label>
              <Input id="product_name" value={formData.product_name} onChange={(e) => handleInputChange('product_name', e.target.value)} placeholder="e.g., Wheat, Corn" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product_type">Product Type</Label>
              <Select value={formData.product_type} onValueChange={(value) => handleInputChange('product_type', value)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Crop Sales</SelectLabel>
                    <SelectItem value="crop">Crop</SelectItem>
                    <SelectItem value="maize">Maize</SelectItem>
                    <SelectItem value="beans">Beans</SelectItem>
                    <SelectItem value="onion">Onion</SelectItem>
                    <SelectItem value="vegetable">Vegetable</SelectItem>
                    <SelectItem value="fruit">Fruit</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Livestock</SelectLabel>
                    <SelectItem value="livestock">Livestock</SelectItem>
                    <SelectItem value="milk">Milk</SelectItem>
                    <SelectItem value="eggs">Eggs</SelectItem>
                    <SelectItem value="meat">Meat</SelectItem>
                    <SelectItem value="dairy">Dairy</SelectItem>
                    <SelectItem value="poultry">Poultry</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Other</SelectLabel>
                    <SelectItem value="honey">Honey</SelectItem>
                    <SelectItem value="seeds">Seeds</SelectItem>
                    <SelectItem value="processed">Processed Products</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="buyer">Buyer</Label>
              <Input id="buyer" value={formData.buyer} onChange={(e) => handleInputChange('buyer', e.target.value)} placeholder="Buyer name (optional)" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="buyer_contact">Buyer Contact</Label>
              <Input id="buyer_contact" value={formData.buyer_contact} onChange={(e) => handleInputChange('buyer_contact', e.target.value)} placeholder="Phone or email" />
            </div>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="item_name">Item Name *</Label>
              <Input id="item_name" value={formData.item_name} onChange={(e) => handleInputChange('item_name', e.target.value)} placeholder="e.g., Seeds, Fertilizer" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Category *</Label>
              <Select value={formData.category} onValueChange={(value) => { handleInputChange('category', value); handleInputChange('item_name', ''); setCropBudgetCat(''); setCropBudgetItem(''); }}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {formData.category && !expenseCategoryOptions.includes(formData.category) && <SelectItem value={formData.category}>{formData.category}</SelectItem>}
                  {expenseCategoryOptions.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {activitiesForExpenseCategory(formData.category).length > 0 && (
              <div className="space-y-2 md:col-span-2">
                <Label>Common activity</Label>
                <Select value={activitiesForExpenseCategory(formData.category).includes(formData.item_name) ? formData.item_name : ''} onValueChange={(value) => handleInputChange('item_name', value)}>
                  <SelectTrigger><SelectValue placeholder="Choose an activity or type a custom item above" /></SelectTrigger>
                  <SelectContent>{activitiesForExpenseCategory(formData.category).map((activity) => <SelectItem key={activity} value={activity}>{activity}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="supplier">Supplier</Label>
              <Input id="supplier" value={formData.supplier} onChange={(e) => handleInputChange('supplier', e.target.value)} placeholder="Supplier name (optional)" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="supplier_contact">Supplier Contact</Label>
              <Input id="supplier_contact" value={formData.supplier_contact} onChange={(e) => handleInputChange('supplier_contact', e.target.value)} placeholder="Phone or email" />
            </div>
          </>
        )}

        {/* Shared fields for income/expense only */}
        {transactionType !== 'capital_injection' && (
          <>
            <div className="space-y-2">
              <Label htmlFor="quantity">Quantity</Label>
              <Input id="quantity" type="number" value={formData.quantity} onChange={(e) => handleInputChange('quantity', e.target.value)} placeholder="0 (optional)" min="0" step="0.1" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="unit">Unit</Label>
              <Input id="unit" value={formData.unit} onChange={(e) => handleInputChange('unit', e.target.value)} placeholder="e.g., kg, lbs, pieces" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="unit_price">{transactionType === 'income' ? 'Unit Price' : 'Unit Cost'}</Label>
              <Input id="unit_price" type="number" value={formData.unit_price} onChange={(e) => handleInputChange('unit_price', e.target.value)} placeholder="0.00 (optional)" min="0" step="0.01" />
            </div>
            {transactionType === 'income' && (
              <div className="space-y-2">
                <Label>Total Amount</Label>
                <Input type="number" value={totalAmount || ''} readOnly className="bg-muted" placeholder="Auto-calculated" />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="payment_status">Payment Status</Label>
              <Select value={formData.payment_status} onValueChange={(value) => handleInputChange('payment_status', value)} disabled={!canEditPaymentStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                </SelectContent>
              </Select>
              {!canEditPaymentStatus && <p className="text-xs text-muted-foreground">Only Admin/Staff can change this status.</p>}
            </div>
          </>
        )}
      </div>

      {/* Date - Manual input */}
      <div className="space-y-2">
        <Label htmlFor="txn-date">Date *</Label>
        <Input
          id="txn-date"
          type="date"
          value={formData.date}
          onChange={(e) => handleInputChange('date', e.target.value)}
          required
        />
      </div>

      {/* Notes */}
      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" value={formData.notes} onChange={(e) => handleInputChange('notes', e.target.value)} placeholder="Additional notes..." rows={3} />
      </div>

      {/* Action Buttons */}
      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={isLoading} className="bg-farm-green hover:bg-farm-green/90">
          {isLoading ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</>) : (
            editMode ? 'Update Record' :
            transactionType === 'income' ? 'Record Sale' :
            transactionType === 'expense' ? 'Record Purchase' :
            'Record Capital Injection'
          )}
        </Button>
      </div>
    </form>
  );
}
