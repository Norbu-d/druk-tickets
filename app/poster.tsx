/**
 * The show poster: public/poster.webp with the event's name, date and time set into the
 * space its artwork leaves empty. Positions are in the image's own pixels (1119 x 1405).
 */
type Props = { title: string; day: string; time: string; venue: string };

export default function Poster({ title, day, time, venue }: Props) {
  // "Druk Live 2027" sets as a big name with the year beneath it.
  const m = title.match(/^(.*\S)\s+(\d{4})$/);
  const name = m ? m[1] : title;
  const year = m?.[2];
  const nameSize = Math.min(178, Math.floor(1420 / name.length));
  const daySize = Math.min(74, Math.floor(720 / day.length));

  return (
    <svg className="poster-art" viewBox="0 0 1119 1405" role="img"
         aria-label={`Poster for ${title}: ${day}, ${time}, ${venue}`}>
      <image href="/poster.webp" width="1119" height="1405" />
      <g className="poster-type" textAnchor="middle">
        <text x="560" y="222" fontSize={nameSize} fill="#FBEFD5">{name}</text>
        {year && <text x="560" y="372" fontSize="136" fill="#FFC40C">{year}</text>}
        <text x="866" y="656" fontSize={daySize} fill="#1B2A8C">{day}</text>
        <text x="950" y="779" fontSize="48" fill="#D93A0B">{time}</text>
      </g>
    </svg>
  );
}
