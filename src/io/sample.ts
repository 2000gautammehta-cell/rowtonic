export function sample() {
  let names =
    "Maya Chen|Arjun Shah|Elena Rossi|Noé Silva|Sara Reed|Aisha Khan|Mika Ito|Jon Bell|Eva Park|Tom Reyes|Ada Silva|Mark Hall|Sofia Costa|Uma Rao|Ana Cruz|Pablo Vega|Mira Das|Sam Fox|Amir Noor|Dan Kim|Ari Wolf|Ben Lo|Mia Ellis|Nia Singh|Ira Hart|Leo Díaz|Bo Wu|Mia Gill|Max King|Remy Roy".split(
      "|",
    );
  let cities = [
    "Toronto",
    "Mumbai",
    "Milan",
    "Lisbon",
    "Austin",
    "London",
    "Tokyo",
    "Boston",
  ];
  let r = names.map((n, i) => [
    String(42 + i).padStart(5, "0"),
    n,
    n
      .toLowerCase()
      .split(" ")[0]
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") +
      "." +
      (i + 1) +
      "@example.org",
    cities[i % 8],
    "2026-06-" + String(11 + (i % 18)).padStart(2, "0"),
  ]);
  r[0][3] = "  Toronto ";
  r[4][3] = "Austin  ";
  r[9][3] = " Mumbai";
  r[1][4] = "17/06/2026";
  r[6][4] = "21/06/2026";
  r[2][2] = "elena@@example.org";
  r[3][1] = "";
  r[11] = r[7].slice();
  return [["Ticket ID", "Full name", "Email", "City", "Sign-up date"], ...r];
}
