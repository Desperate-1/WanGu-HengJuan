export default function OpenScrollButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="ps-open" onClick={onClick} aria-label="阅卷：查看已到访的朝代">
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M2 5h12M2 11h12M4 3.5c-1.4 0-1.4 9 0 9M12 3.5c1.4 0 1.4 9 0 9" />
      </svg>
      <span>阅卷</span>
    </button>
  );
}