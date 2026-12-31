# Phase 23: responsive and accessibility verification

Completes audit slice F for the existing workbench. This is an automated
accessibility and reflow pass, not a formal WCAG certification or a substitute
for assistive-technology and physical print review.

- The mobile navigation drawer now returns focus to its opener on dismissal,
  and moves focus to the main content after successful navigation.
- Public sign-in and registration layouts include a keyboard skip link.
- Focused controls scroll clear of the sticky header. Reduced-motion mode
  disables workspace animations and transitions rather than shortening them.
- The isolated browser check covers 320, 390, 900 and 1440 CSS-pixel widths;
  representative WCAG A/AA axe rules; keyboard focus and Escape; reduced
  motion; offline/online recovery; and a 200% CSS-zoom reflow simulation.
- Actual print PDF geometry, file integrity and stale-cover handling remain
  covered by the Phase 22 isolated PDF/cover checks.

The full browser check runs in the Code 6/7 workflow. Routine development
continues to use the focused push gate. Manual screen-reader and physical
print proofs remain owner review tasks. No production data or release changes.
