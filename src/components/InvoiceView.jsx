import { useState } from 'react';
import { createPortal } from 'react-dom';
import { SHOP } from '../config';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// GST breakup per rate. Prices are GST-inclusive; the discount is spread across all items.
function gstSummary(sale) {
  const subtotal = Number(sale.subtotal);
  const factor = subtotal > 0 ? Number(sale.total) / subtotal : 1;
  const groups = {};
  sale.sale_items.forEach((it) => {
    const rate = Number(it.gst_percent);
    const gross = Number(it.price) * it.qty * factor;
    const tax = (gross * rate) / (100 + rate);
    if (!groups[rate]) groups[rate] = { rate, taxable: 0, tax: 0 };
    groups[rate].taxable += gross - tax;
    groups[rate].tax += tax;
  });
  return Object.values(groups).sort((a, b) => a.rate - b.rate);
}

function InvoiceBody({ sale, receipt, className = '' }) {
  const date = new Date(sale.sale_date).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const gst = SHOP.showGst ? gstSummary(sale) : [];

  return (
    <div className={`invoice ${receipt ? 'receipt' : ''} ${className}`}>
      {sale.status === 'cancelled' && <div className="inv-cancel">CANCELLED</div>}
      <div className="inv-head">
        <h2>{SHOP.name}</h2>
        <div>{SHOP.address}</div>
        <div>Ph: {SHOP.phone}</div>
        {SHOP.gstin && <div>GSTIN: {SHOP.gstin}</div>}
      </div>

      <div className="inv-title">{SHOP.showGst ? 'TAX INVOICE' : 'BILL'}</div>
      <div className="inv-meta">
        <span>Bill No: <b>{sale.bill_no}</b></span>
        <span>{date}</span>
        <span>
            Payment: {Number(sale.paid) === 0 && Number(sale.total) > 0 ? 'CREDIT' : sale.payment_mode.toUpperCase()}
        </span>
      </div>
      {sale.customers && (
        <div className="inv-cust">
            Customer: <b>{sale.customers.name}</b>
            {sale.customers.phone ? ` · ${sale.customers.phone}` : ''}
        </div>
      )}

      <table className="inv-table">
        <thead>
          <tr><th>#</th><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>
        </thead>
        <tbody>
          {sale.sale_items.map((it, i) => (
            <tr key={it.id}>
              <td>{i + 1}</td>
              <td>{it.name}</td>
              <td>{it.qty}</td>
              <td>{money(it.price)}</td>
              <td>{money(it.price * it.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="inv-totals">
        <div><span>Subtotal</span><span>{money(sale.subtotal)}</span></div>
        {Number(sale.discount) > 0 && (
          <div><span>Discount</span><span>- {money(sale.discount)}</span></div>
        )}
        <div className="inv-grand"><span>TOTAL</span><span>{money(sale.total)}</span></div>
        {Number(sale.paid) < Number(sale.total) && (
            <>
                <div><span>Paid</span><span>{money(sale.paid)}</span></div>
                <div className="inv-due">
                    <span>Balance due</span>
                    <span>{money(Number(sale.total) - Number(sale.paid))}</span>
                </div>
            </>
        )}
      </div>

      {gst.length > 0 && (
        <table className="inv-table gst">
          <thead>
            <tr><th>GST %</th><th>Taxable</th><th>CGST</th><th>SGST</th></tr>
          </thead>
          <tbody>
            {gst.map((g) => (
              <tr key={g.rate}>
                <td>{g.rate}%</td>
                <td>{money(g.taxable)}</td>
                <td>{money(g.tax / 2)}</td>
                <td>{money(g.tax / 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="inv-foot">
        <div>{SHOP.footer}</div>
        {SHOP.terms && <small>{SHOP.terms}</small>}
      </div>
    </div>
  );
}

export default function InvoiceView({ sale, title, onClose, closeLabel = 'Close' }) {
  const [paper, setPaper] = useState('a4');

  const print = (p) => {
    setPaper(p);
    // wait a moment so the page size style is applied before the print dialog opens
    setTimeout(() => window.print(), 150);
  };

  return (
    <div className="card">
      {title && <h3>{title}</h3>}
      <div className="row">
        <button onClick={() => print('a4')}>Print (A4)</button>
        <button onClick={() => print('receipt')}>Print receipt (80mm)</button>
        {onClose && <button className="secondary" onClick={onClose}>{closeLabel}</button>}
      </div>

      {/* what you see on screen */}
      <InvoiceBody sale={sale} />

      {/* what gets printed (the rest of the app is hidden while printing) */}
      {createPortal(
        <div className="print-only">
          <style>{`@page { size: ${paper === 'receipt' ? '80mm auto' : 'A4'}; margin: ${paper === 'receipt' ? '3mm' : '12mm'}; }`}</style>
          <InvoiceBody sale={sale} receipt={paper === 'receipt'} />
        </div>,
        document.body
      )}
    </div>
  );
}