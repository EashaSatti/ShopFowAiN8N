import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

export interface OrderDraft {
  fullName: string;
  email: string;
  address: string;
  phone: string;
  item: string;
  quantity: number;
  paymentMethod: 'Cash on Delivery' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash';
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PK_PHONE_REGEX = /^(?:03\d{2}-?\d{7}|\+92-?3\d{2}-?\d{7})$/;

export function OrderModal({
  onClose,
  onSubmitDraft,
}: {
  onClose: () => void;
  onSubmitDraft: (message: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [item, setItem] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState<OrderDraft['paymentMethod']>('Cash on Delivery');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanAddress = address.trim();
    const cleanPhone = phone.trim().replace(/\s+/g, '');
    const cleanItem = item.trim();
    const qty = Number(quantity);

    if (cleanName.length < 2) nextErrors.fullName = 'Enter your full name.';
    if (!EMAIL_REGEX.test(cleanEmail)) nextErrors.email = 'Enter a valid email address.';
    if (cleanAddress.length < 6) nextErrors.address = 'Enter your delivery address.';
    if (!PK_PHONE_REGEX.test(cleanPhone)) {
      nextErrors.phone = 'Use Pakistani mobile format: 03XX-XXXXXXX or +92-3XX-XXXXXXX.';
    }
    if (cleanItem.length < 2) nextErrors.item = 'Enter the product name or SKU.';
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      nextErrors.quantity = 'Enter a quantity between 1 and 100.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const composed = [
      'I would like to place an order. Please calculate the total, show me an order summary, and ask me to confirm before finalizing.',
      `Full name: ${cleanName}`,
      `Email: ${cleanEmail}`,
      `Phone: ${cleanPhone}`,
      `Address: ${cleanAddress}`,
      `Item: ${cleanItem}`,
      `Quantity: ${qty}`,
      `Payment method: ${paymentMethod}`,
    ].join('\n');

    onSubmitDraft(composed.slice(0, 1000));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="order-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Place an order
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              This sends your details to ShopFlow AI to prepare an order summary. You will confirm separately before the order is saved.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order form"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="order-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full name *
              </label>
              <input
                id="order-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ayesha Khan"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              {errors.fullName && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.fullName}</p>}
            </div>

            <div>
              <label htmlFor="order-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email *
              </label>
              <input
                id="order-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.email}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="order-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phone (Pakistan) *
            </label>
            <input
              id="order-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0300-1234567 or +92-300-1234567"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            {errors.phone && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="order-address" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Delivery address *
            </label>
            <textarea
              id="order-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, sector/block, city"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            {errors.address && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.address}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="order-item" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Product name or SKU *
              </label>
              <input
                id="order-item"
                type="text"
                value={item}
                onChange={(e) => setItem(e.target.value)}
                placeholder="e.g. Wireless Earbuds Pro X (SF-EL-001)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              {errors.item && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.item}</p>}
            </div>

            <div>
              <label htmlFor="order-qty" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Quantity *
              </label>
              <input
                id="order-qty"
                type="number"
                min={1}
                max={100}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              {errors.quantity && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.quantity}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="order-payment" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Payment method *
            </label>
            <select
              id="order-payment"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as OrderDraft['paymentMethod'])}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              <option value="Cash on Delivery">Cash on Delivery</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Easypaisa">Easypaisa</option>
              <option value="JazzCash">JazzCash</option>
            </select>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-700 hover:bg-sky-800 text-white px-5 py-2 text-sm font-medium transition-colors cursor-pointer"
            >
              Review order summary
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
