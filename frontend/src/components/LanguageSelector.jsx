import { LANGUAGES } from "../data/seedData";

export default function LanguageSelector({ value, onChange, id = "language-select" }) {
  return (
    <select
      id={id}
      className="form-control"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: "auto", minWidth: "160px" }}
    >
      {LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.code}>
          {lang.label} ({lang.nativeLabel})
        </option>
      ))}
    </select>
  );
}
