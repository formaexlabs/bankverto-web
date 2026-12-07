export default function GrayHalftoneField() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 0,
        backgroundImage: "radial-gradient(rgba(7, 6, 7, 0.065) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    />
  );
}
