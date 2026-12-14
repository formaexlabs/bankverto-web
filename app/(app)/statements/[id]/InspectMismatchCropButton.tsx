'use client';

export default function InspectMismatchCropButton({
  transactionId,
  label = 'Inspect Source Crop',
}: {
  transactionId: string;
  label?: string;
}) {
  function handleClick() {
    const rowElement = document.getElementById(`tx-row-${transactionId}`);
    if (rowElement) {
      rowElement.scrollIntoView({behavior: 'smooth', block: 'center'});
    }
    window.dispatchEvent(
      new CustomEvent('bankverto:inspect-source-crop', {detail: {transactionId}}),
    );
  }

  return (
    <button
      type="button"
      className="btn small primary"
      onClick={handleClick}
      style={{borderRadius: 8, minHeight: 38}}
    >
      {label}
    </button>
  );
}
