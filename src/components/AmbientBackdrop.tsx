export function AmbientBackdrop() {
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-canvas"
      aria-hidden="true"
    >
      {/* Real ambient concert, DJ booth, and dancefloor photography at calibrated low opacity */}
      <div className="absolute inset-0 grid grid-rows-3 lg:grid-rows-1 lg:grid-cols-3 gap-0 ambient-layer blur-[1.5px]">
        <img
          src="/src/assets/images/ambient_concert_crowd_1796518254251.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <img
          src="/src/assets/images/ambient_dj_booth_1796518254520.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <img
          src="/src/assets/images/ambient_dancefloor_lights_1796518254900.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
      </div>

      {/* Balanced dark charcoal scrim so scenes remain clearly felt without competing with text */}
      <div className="absolute inset-0 bg-canvas/55" />

      {/* Subtle cyan & violet atmospheric tint + radial vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.12), transparent 44%), radial-gradient(circle at 82% 76%, rgba(167, 139, 250, 0.12), transparent 46%), radial-gradient(ellipse at 50% 45%, rgba(16, 19, 29, 0.18) 0%, rgba(16, 19, 29, 0.86) 86%)',
        }}
      />
    </div>
  );
}
