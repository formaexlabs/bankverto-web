export default function GrayHalftoneField() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 0,
        backgroundImage:
          "radial-gradient(rgba(7, 6, 7, 0.085) 1.25px, transparent 1.25px), radial-gradient(circle at 18% 20%, rgba(252, 80, 0, 0.06), transparent 45%), radial-gradient(circle at 82% 75%, rgba(82, 74, 233, 0.06), transparent 45%)",
        backgroundSize: "24px 24px, 100% 100%, 100% 100%",
        maskImage: "linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)",
      }}
    />
  );
}
