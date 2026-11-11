/** The brand kit's logo, unaltered: one file for dark pages and one for light; CSS shows the one for the theme. */
export function BrandLogo() {
  return (
    <>
      <img class="brand-logo brand-logo--dark" src="/brand/branespace-unified-gradient-on-dark.svg"
        width="1440" height="300" alt="branespace.ai" decoding="async" />
      <img class="brand-logo brand-logo--light" src="/brand/branespace-unified-gradient-on-light.svg"
        width="1440" height="300" alt="branespace.ai" decoding="async" />
    </>
  );
}
