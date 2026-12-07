/** Inline validation / server message under a field or form. */
function ErrorMessage({ message, block }: { message?: string; block?: boolean; disableMargin?: boolean }) {
  if (!message) return null;
  return block ? (
    <p className="form-error is-danger" role="alert">
      {message}
    </p>
  ) : (
    <p className="field-error" role="alert">
      {message}
    </p>
  );
}

export default ErrorMessage;
