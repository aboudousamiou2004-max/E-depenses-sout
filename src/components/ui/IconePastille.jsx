// Icône plate dans une pastille arrondie teintée de sa couleur (tuiles, fenêtres et graphiques de la Caisse).
export default function IconePastille({ icon: Icon, color = "#0A84FF", size = 44, className = "" }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.3, background: `${color}1f`, color }}
    >
      {Icon && <Icon size={Math.round(size * 0.48)} strokeWidth={2.3} />}
    </span>
  );
}
