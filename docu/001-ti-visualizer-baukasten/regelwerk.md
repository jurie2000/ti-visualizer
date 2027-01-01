# Regelwerk 001: Kombinationsregeln der TI-Komponenten

**Stand:** 2026-12-23. Jede Regel hat mindestens eine Quelle oder ist
ausdrücklich als Vereinfachung oder offen markiert.
**Bezug:** [architektur.md](./architektur.md) · [GitHub-Issues](https://github.com/jurie2000/ti-visualizer/issues)
**Quellen:** [quellen.md](./quellen.md)

## Zweck und Aufbau

Dieses Dokument ist die fachliche Quelle für die Regel-Engine und den
Datenkatalog. Jede Regel hat eine ID, eine Erklärung, einen Status und
eine Quelle.

| Status | Bedeutung |
|---|---|
| **bestätigt** | in einer gematik-Quelle ausdrücklich belegt |
| **plausibel** | aus gematik-Quellen abgeleitet, aber nicht wörtlich belegt |
| **Vereinfachung** | für den Lernzweck vereinfacht. Die Quelle beschreibt den echten Sachverhalt |
| **offen** | noch ohne Beleg oder zu entscheiden |

**Quellenkürzel** (alle Links in [quellen.md](./quellen.md)):
Spezifikationen werden mit ihrem gematik-Kürzel genannt (z. B.
`gemSpec_KT`). Weitere Kürzel: **Arch** = gemKPT_Arch_TIP ·
**DVO** = gemInfo_Anschluss_TI_DVO · **KH** = gemInfo_Anschluss_KH_TI
(Anschluss von Krankenhäusern) · **Betriebsarten** = Infoblatt
Betriebsarten des Konnektors · **PM eAU** = gematik-Pressemitteilung eAU ·
**KIM-DK** = Fachverfahren und Dienstkennungen KIM · **FP** =
gematik-Fachportal-Seite zur jeweiligen Anwendung.

Abschnitte: 1 Gerätetypen · 2 Anschlüsse · 3 Verbindungsarten ·
4 Verbindungsregeln · 5 Karten · 6 Aktionen · 7 Abläufe ·
8 Konfiguration · 9 Prüfregeln · 10 Herausforderungen (entfernt) · 11 Modus Einfach
und Erweitert · 12 Offene Fragen · 13 Presets · 14 Linienführung ·
15 Rückgängig-Leiste · 16 Isometrische Ansicht (entfernt) ·
17 Räume, Stockwerke und Gebäude · 18 3D-Ansicht · 19 Szenarien ·
20 Menüs und Anordnen

## 1. Gerätetypen

Die Topologie ist in beiden Modi dieselbe, alle Geräte sind in beiden Modi
sichtbar (Abschnitt 11). „neu“ = nicht im Mockup.

### 1.1 Software, Rechner und Clients

**Auslegung (2026-11-13):** Software (`pvs`, `kis`, `avs`, `pflege`, `ris`, `lis`; Kategorie `primary`, Name „Software“) läuft auf einem Rechner (Kategorie `computer`, Name „Rechner“: `pc`, `server`, `tab`, `mobil`). Das Netzkabel hängt am Rechner, nicht an der Software. Die Software wird dem Rechner über „läuft auf“ (Anschlussart `host`, Abschnitt 2.1) zugeordnet. Quelle: Infomodell in gemILF_PS (Clientsystem läuft am Arbeitsplatz); die Verkabelung selbst nennt keine Quelle (Vereinfachung). Das Tablet ist ein Rechner, trägt aber keine Software (es ist nur Client des KIS, ohne `soft`-Anschluss). KIM-Clientmodul und TI-Messenger-Client zählen zur Kategorie Software, bekommen noch keinen `host`-Anschluss. **Auslegung (2026-11-13):** Beide bleiben eigenständige Komponenten ohne `host` (Vereinfachung); die Quellen nennen keinen Rechner, auf dem sie laufen. **SaaS:** Software kann auf einem Cloud-Server (`cloud`, Rechenzentrum im Internet) laufen. Der PC bekommt sie über „Internet-Zugriff“ (`web`). Die gematik spezifiziert Primärsysteme nicht; Anbieter von TI-as-a-Service betreiben die Anbindung im Rechenzentrum (Quellen nicht gematik, quellen.md Abschnitt 7). **Auslegung (2026-11-21, Issue #221):** Der Cloud-Server steht für das Rechenzentrum des Anbieters. Dort hängt ein TI-Gateway am Cloud-Server (LAN) und am VPN-Zugangsdienst; sein WAN am Internet bleibt erlaubt, wird für den Weg des Kartenterminals aber nicht gebraucht (Auslegung 2026-11-21, Issue #221: Kartenterminal → Internet → Cloud-Server → Gateway). Die Software der Cloud erreicht die TI über dieses Gateway (TI 1.0) bzw. über das Internet zu ZETA Guard und PoPP-Service (TI 2.0). Ein Konnektor im Rechenzentrum bleibt ausgeschlossen (X-1). Der Kurzweg PC ↔ Cloud-Server (Internet-Zugriff) bleibt. Quellen: CGM_ManagedTI, Concat_TIaaS (nicht gematik, quellen.md Abschnitt 7), gemF_TI-Gateway. Status: Vereinfachung.

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `pvs` | Praxisverwaltungssystem | bestätigt | gemILF_PS |
| `kis` | Krankenhausinformationssystem | bestätigt | gemILF_PS, KH |
| `avs` | Apothekenverwaltungssystem | bestätigt | gemILF_PS, gemF_eRp_Autorisierung_Apo |
| `pflege` | Pflege-Software (Pflegeeinrichtung), neu | bestätigt | gematik Pflege-FAQ |
| `ris` | Radiologie-Informationssystem | plausibel (Subsystem im Krankenhaus) | KH |
| `lis` | Labor-Informationssystem | plausibel (Subsystem im Krankenhaus) | KH |
| `pc` | Arbeitsplatz-PC | bestätigt (Arbeitsplatz im Infomodell) | gemILF_PS |
| `server` | Server, neu | plausibel | gemILF_PS, DVO |
| `cloud` | Cloud-Server (SaaS), neu | Vereinfachung | gemILF_PS, CGM_ManagedTI, Concat_TIaaS |
| `tab` | Visite-Tablet (KIS-Client per WLAN) | plausibel | gemILF_PS, KH |
| `mobil` | Dienst-Smartphone (mobiler Arbeitsplatz, PS-App mit NFC), neu | plausibel | gemILF_PS, Info_VSDM2_ZETA_PoPP |
| `kimcm` | KIM-Clientmodul, neu | bestätigt | gemSpec_CM_KOMLE |
| `timc` | TI-Messenger-Client, neu | bestätigt | gemSpec_TI-M_Basis |

**Auslegung (2026-11-26, Issue #254):** Das Dienst-Smartphone (`mobil`) ist ein
Rechner mit den Fähigkeiten `trigger` und `nfcCard`, ohne `workplace` (sonst
meldete P-29 einen Fehler) und ohne Konfiguration. Die Software (PS-App)
läuft darauf („läuft auf“), seine Netzverbindung ist nur das Internet
(Mobilfunk). Die eGK steckt per NFC im Smartphone (K-6: nur eGK, ohne PIN).
Ein Standard-Kartenleser ist nicht abgebildet. Der Typ ist neu, weil das
Visite-Tablet weder Software trägt noch NFC liest und per WLAN am Konnektor
hängt. Status: plausibel.

### 1.2 Smartcards

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `egk` | elektronische Gesundheitskarte | bestätigt | gemSpec_eGK_ObjSys_G2_1 |
| `hba` | Heilberufsausweis | bestätigt | gemSpec_HBA_ObjSys |
| `smcb` | Institutionskarte SMC-B | bestätigt | gemSpec_SMC-B_ObjSys_G2_1 |
| `hsmb` | HSM-B (Institutionsausweis im TI-Gateway), neu | plausibel | gemF_TI-Gateway, Info_VSDM2_ZETA_PoPP |

Smartcards sind **keine Knoten** auf der Fläche. Sie stecken in
Geräten mit der Fähigkeit `cardSlots`, `nfcCard`, `egkReader` oder `hsmSlot` (Abschnitt 5). Die
Tabelle nennt die Kartenarten.

Technische Karten sind ebenfalls keine Knoten, sondern Eigenschaften:
gSMC-KT im Kartenterminal, gSMC-K im Konnektor (Zertifikat, siehe
P-18). Quelle: Arch, gemSpec_KT.

### 1.3 Kartenterminals

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `kt` | eHealth-Kartenterminal | bestätigt | gemSpec_KT |
| `mkt` | Mobiles Kartenterminal (offline) | bestätigt | gemSpec_MobKT |
| `leser` | Standardkartenleser (USB am Rechner, nur eGK), neu | bestätigt | gemSpec_PoPP_Service, gemSpec_VSDM_2 |
| `cardlink` | eHealth-CardLink (Dienst im Internet ohne Kartenslots, liest die eGK über das Smartphone der versicherten Person) | bestätigt | gemSpec_eHealth-CardLink, FP eHealth-CardLink |

### 1.4 Lokales Netz

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `switch` | Switch | plausibel | DVO |
| `router` | Internet-Router (IAG, Internet Access Gateway), mit WLAN | bestätigt | Betriebsarten, gemSpec_Kon |
| `ap` | WLAN Access Point | plausibel | DVO |
| `fw` | Firewall, neu | bestätigt (im Parallelbetrieb nötig) | Betriebsarten |

### 1.5 Zugang zur TI und Netze

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `kon` | Konnektor | bestätigt | gemSpec_Kon |
| `konrz` | Einbox-Konnektor im Rechenzentrum (TIaaS), neu | plausibel | gemSpec_Kon |
| `gateway` | TI-Gateway (Zugangsmodul + HSK-Instanz) | bestätigt | gemF_TI-Gateway |
| `vpn` | VPN-Zugangsdienst | bestätigt | Arch, gemSpec_VPN_ZugD |
| `internet` | Internet (Transportnetz), neu | bestätigt | Arch |
| `zentral` | Zentrales Netz der TI, neu | bestätigt | Arch, gemSpec_Net |

Auslegung (2026-11-19, Issue #211): Den Highspeed-Konnektor (`hskon`) gibt
es im Katalog nicht mehr. Die HSK ist Teil des TI-Gateways (gemF_TI-Gateway)
und kein eigenes Gerät. Alte Dateien laden `hskon` als `gateway`
(Anschluss `lan0`/`lan1` wird `lan`), der Import meldet das als Hinweis.
Status: Vereinfachung.

Auslegung (2026-12-23, Issue #277): Das TI-Gateway gehört nicht zur
Zero-Trust-Architektur der TI 2.0. Es fasst den Zugang und Teile des Konnektors
in einem Dienst des Anbieters zusammen und bietet die Schnittstellen der TI 1.0
(gemF_TI-Gateway Kap. 1, 2). Status: bestätigt.

### 1.6 Zentrale Dienste (neu)

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `dns` | Namensdienst | bestätigt | gemSpec_Net |
| `ntp` | Zeitdienst | bestätigt | gemSpec_Net |
| `vzd` | Verzeichnisdienst (FHIR-Directory) | bestätigt | gemSpec_VZD, gemSpec_VZD_FHIR_Directory |
| `tsl` | TSL-Dienst mit OCSP-Responder | bestätigt | gemSpec_TSL, gemSpec_PKI |
| `ksr` | Konfigurationsdienst (KSR), liefert Updates für Konnektor und Kartenterminals. | bestätigt | gemSpec_Kon (TIP1-A_4834-02, TIP1-A_5153, TIP1-A_6025), gemSpec_KT (TIP1-A_6481) |
| `idp` | Identity Provider (IDP, Anmeldedienst der TI, Issue #338) | bestätigt | gemSpec_IDP_FD, gemILF_PS_eRp (Kap. 4.2), gemILF_PS_ePA (Kap. 3.2) |
| `idpsek` | Sektoraler IDP (GesundheitsID) | bestätigt | gemSpec_IDP_Sek |

### 1.7 Fachdienste

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `vsdm` | VSDM-Fachdienst der Krankenkasse | bestätigt | gemSysL_VSDM, gemSpec_VSDM_2 |
| `erp` | E-Rezept-Fachdienst | bestätigt | gemSpec_FD_eRp |
| `kim` | KIM-Fachdienst | bestätigt | gemSpec_FD_KOMLE |
| `tim` | TI-Messenger-Fachdienst | bestätigt | gemSpec_TI-M_Basis |
| `epa` | ePA-Aktensystem | bestätigt | gemSpec_Aktensystem_ePAfueralle |

### 1.8 Versicherte und Gegenstellen (neu)

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `kk` | Krankenkasse (Empfänger z. B. der eAU) | bestätigt | PM eAU, KIM-DK |
| `erpapp` | E-Rezept-App der Versicherten | bestätigt | gemSpec_eRp_FdV |
| `epaapp` | ePA-App der Versicherten | bestätigt | gemSpec_Aktensystem_ePAfueralle |

Kategorien haben je eine farbenblind-sichere Farbe und eine eigene Form
(Mockup, Issue #561): Software Kapsel, Rechner Kasten, Kartenterminals Kasten
mit Kartenkerbe, Lokales Netz Netzwerkbuchse, Netzwerk Torbogen, Fachdienste
Sechseck, TI 2.0 Schräge, Zentrale Dienste Achteck, Versicherte Sprechblase.
Smartcards stecken im Gerät und haben keine eigene Kachel. Die Kachel zeigt das
Symbol auf einem Farbfeld, den Kurznamen, den Arbeitsplatz und die gesteckten
Karten. Die Anschlüsse stehen unter „Auswahl“ und in „Anschlüsse wählen“.

Mehrere Geräte desselben Typs ohne eigenen Namen tragen eine Nummer in der
Reihenfolge, in der sie hinzukamen, etwa „Konnektor 1“ und „Konnektor 2“. Ein
einzelnes bleibt ohne Nummer. Der Name ist überall gleich, interne IDs
erscheinen nicht. (Issue #560)

Auslegung (2026-12-30, Issue #560): Wird ein Gerät gelöscht, rücken die Nummern
nach. Ein eigener Name zählt nicht mit.

### 1.9 Fähigkeiten

Fähigkeiten im Katalog legen fest, was ein Gerätetyp darf. Die
Regel-Engine und das Dateischema prüfen dagegen.

| Fähigkeit | Bedeutung | Gerätetypen |
|---|---|---|
| `cardSlots` | nimmt gesteckte Karten auf | `kt`, `mkt` |
| `nfcCard` | liest die eGK kontaktlos | `cardlink`, `erpapp`, `epaapp`, `mobil` |
| `egkReader` | liest die eGK am Rechner, nur für den PoPP-Token (K-13) | `leser` |
| `netConfig:konnektor` | Einstellungen als KonnektorConfig | `kon`, `konrz`, `gateway` |
| `netConfig:terminal` | Einstellungen als TerminalConfig | `kt`, `cardlink` |
| `netConfig:client` | Einstellungen als ClientConfig (IP, Gateway, Route, VLAN gehören dem Rechner, nicht der Software) | `pc`, `server`, `tab`, `kimcm` |
| `workplace` | hat einen Arbeitsplatz im Sinne von P-29 und bietet die Aktionen der Software an | `pc`, `tab` |
| `trigger` | startet die Aktionen der Software, die auf ihm läuft (der Cloud-Server hat sie nicht) | `pc`, `server`, `tab`, `mobil` |
| `netConfig:router` | Einstellungen als RouterConfig | `router` |
| `netConfig:infra` | Einstellungen als InfraConfig (nur Grundfelder) | `switch`, `ap`, `fw` |
| `zugang` | gehört zur Gruppe „Zugang“ in Abschnitt 4 und 6 | `kon`, `konrz`, `gateway` |

### 1.10 TI 2.0 (neu)

Eigene Kategorie „TI 2.0“ (Palette und Katalog), Farbe Violett und Form
Parallelogramm, damit sie sich von den anderen Kategorien abhebt (Farbe
nie allein). Zur TI 2.0 zählen ZETA Guard, PoPP-Service und VSDM 2.0. `vsdm`
(VSDM 1.0) bleibt in 1.7.

| Schlüssel | Name | Status | Quelle |
|---|---|---|---|
| `zeta` | ZETA Guard (Zugangspunkt der TI 2.0) | plausibel | gemSpec_ZETA, Info_VSDM2_ZETA_PoPP |
| `popp` | PoPP-Service (von 1.7 hierher verschoben) | bestätigt | gemSpec_PoPP_Service |
| `vsdm2` | VSDM-2.0-Dienst | plausibel | gemSpec_VSDM_2, gemSpec_ZETA |

## 2. Anschlüsse

Ein **Anschluss** ist die Buchse an einem Gerät (im Datenmodell `port`).
Davon zu unterscheiden ist der **Netzport** eines Protokolls (z. B. 4742
für SICCT), siehe Abschnitt 3.

### 2.1 Anschlussarten

| Art | Bezeichnung | Status | Quelle |
|---|---|---|---|
| `eth` | Ethernet (RJ45) | Vereinfachung | DVO |
| `wan` | WAN-Seite zum Router bzw. Internet | Vereinfachung | Betriebsarten |
| `usb` | USB | bestätigt (Mobiles KT) | gemSpec_MobKT |
| `wifi` | WLAN (Funk) | plausibel | DVO |
| `net` | Anschluss an ein Netz (Internet, Zentrales Netz) | Vereinfachung | Arch |
| `tun` | VPN-Zugang (logisch) | bestätigt | Arch, gemSpec_VPN_ZugD |
| `ti` | Anschluss am Zentralen Netz (logisch) | bestätigt | Arch |
| `host` | Läuft auf (logisch, kein Kabel) | Vereinfachung | gemILF_PS |
| `web` | Zugriff über das Internet (logisch, kein Kabel) | Vereinfachung | gemILF_PS, CGM_ManagedTI, Concat_TIaaS |
| `app` | Anwendungsverbindung (logisch: Software mit Konnektor, Software mit Software, mobilem KT) | Vereinfachung | gemILF_PS |

Karten haben keine Anschlüsse. Wie sie in Geräte kommen, regelt
Abschnitt 5.

### 2.2 Anschlüsse je Gerät

„mehrfach“ = beliebig viele Verbindungen, sonst genau eine.

| Gerät | Anschlüsse | Status | Quelle |
|---|---|---|---|
| PVS, AVS, Pflege | Anwendung (`app`, mehrfach), Läuft auf (`host`, mehrfach: dieselbe Software läuft auf mehreren Rechnern) | Vereinfachung (Software hat kein Ethernet, das Kabel hängt am Rechner) | gemILF_PS |
| PC | Ethernet0, USB0, USB1, Software (`host`, mehrfach), Internet-Zugriff (`web`, mehrfach) | Mockup, plausibel; „Software“ und „Internet-Zugriff“ Vereinfachung | gemILF_PS |
| Server | Ethernet0, Ethernet1, Software (`host`, mehrfach) | plausibel | gemILF_PS, DVO |
| Cloud-Server | Internet (`net`, mehrfach), LAN (`eth`, mehrfach, zum TI-Gateway im Rechenzentrum), Internet-Zugriff (`web`, mehrfach), Software (`host`, mehrfach) | Vereinfachung (Auslegung 2026-11-21, Issue #221) | gemILF_PS, CGM_ManagedTI, Concat_TIaaS |
| KIS | Anwendung (`app`, mehrfach: Konnektor, RIS, LIS, mobiles KT), Läuft auf (`host`, mehrfach) | Vereinfachung | KH, gemILF_PS |
| RIS, LIS | KIS-Schnittstelle (`app`), Läuft auf (`host`, mehrfach) | Vereinfachung | KH |
| Visite-Tablet | WLAN0, USB-C | Mockup, plausibel | KH |
| Dienst-Smartphone | Internet (`net`), Software (`host`, mehrfach) | Vereinfachung (Issue #254) | gemILF_PS, Info_VSDM2_ZETA_PoPP |
| KIM-Clientmodul | LAN0 (`eth`, mehrfach, spricht mit Primärsystem und Zugang) | Vereinfachung | gemSpec_CM_KOMLE |
| TI-Messenger-Client | WAN (Internet) | plausibel | gemSpec_TI-M_Basis |
| eHealth-KT | LAN0 | bestätigt | gemSpec_KT |
| Mobiles KT | USB0 | bestätigt | gemSpec_MobKT |
| Standardkartenleser | USB0 | plausibel | gemSpec_PoPP_Service, gemSpec_VSDM_2 |
| eHealth-CardLink | WAN (Internet, mehrfach) | bestätigt (Dienst im Internet) | gemSpec_eHealth-CardLink, FP eHealth-CardLink |
| Switch | Port 1 bis 8 | Mockup, Vereinfachung | DVO |
| Router (IAG) | LAN1 bis LAN4, WLAN (mehrfach), WAN | Mockup, plausibel | Betriebsarten |
| Access Point | LAN (PoE), WLAN (mehrfach) | Mockup, plausibel | DVO |
| Firewall | LAN, WAN | plausibel | Betriebsarten |
| Konnektor, TI-Gateway | LAN (mehrfach), WAN, VPN (`tun`, logisch); das TI-Gateway zusätzlich TI (`ti`, mehrfach, zum Zentralen Netz und zu den Diensten, Issue #241) | Vereinfachung: physisch hat der Konnektor einen LAN-Anschluss hinter einem Switch. Im Modell trägt er mehrere, damit im Modus Einfach Primärsystem, Kartenterminal und KIM-Clientmodul direkt daran hängen können | gemSpec_Kon, Betriebsarten |
| Einbox-Konnektor im Rechenzentrum | LAN (mehrfach), VPN (`tun`, logisch) | Vereinfachung: sein LAN ist per VPN mit dem Router der Einrichtung verbunden | gemSpec_Kon (TIP1-A_4724) |
| VPN-Zugangsdienst | Zugangspunkt (`tun`, mehrfach), Zentrales Netz (`ti`, mehrfach), Internet (`net`) | bestätigt | Arch |
| Internet | Netz (`net`, mehrfach) | Vereinfachung | Arch |
| Zentrales Netz | Netz (`ti`, mehrfach) | Vereinfachung | Arch |
| Zentrale Dienste, Fachdienste, Krankenkasse (ohne PoPP, TI-Messenger-FD und sektoralen IDP, Issue #278) | TI-Zugang (`ti`, mehrfach) | bestätigt | Arch, gemSpec_Net |
| E-Rezept-FD, ePA, IDP, sektoraler IDP, PoPP, TI-Messenger-FD | Internet (`net`, mehrfach), bei E-Rezept-FD, ePA und IDP zusätzlich zum TI-Zugang | bestätigt | gemSpec_eRp_FdV, gemSpec_Aktensystem_ePAfueralle, gemSpec_IDP_Sek, gemSpec_PoPP_Service, gemSpec_TI-M_Basis |
| Verzeichnisdienst | zusätzlich Internet (`net`, mehrfach) | bestätigt | gemSpec_VZD_FHIR_Directory, gemSpec_eRp_FdV |
| E-Rezept-App, ePA-App | Internet (`net`, mehrfach) | bestätigt | gemSpec_eRp_FdV |
| ZETA Guard | Internet (`net`, mehrfach) | Vereinfachung | gemSpec_ZETA, Info_VSDM2_ZETA_PoPP |
| VSDM 2.0 | ZETA-Anbindung (`net`, mehrfach) | Vereinfachung | gemSpec_VSDM_2, gemSpec_ZETA |

### 2.3 Verträglichkeit

- **A-1** Gleiche Arten passen zusammen, außer `wan` mit `wan`. (Mockup,
  Vereinfachung)
- **A-2** Zusätzlich erlaubt: `eth` mit `wan`, `wan` mit `net`, `tun` mit `net`.
  (Vereinfachung nach Arch)
- **A-6** `app` passt zu `app`, `eth` und `usb`. Das ist der logische
  Kurzweg der Software ohne Rechner (der Rechner ist auch in Einfach sichtbar)
  (Software ↔ Konnektor, Software ↔ KIM-Clientmodul, Software ↔ mobiles KT,
  RIS/LIS ↔ KIS). (Vereinfachung)
- **A-3** Der Nutzer wählt das Anschlusspaar, vorbelegt ist das erste freie,
  verträgliche. Passt auf beiden Seiten nur ein freier Anschluss, entsteht die
  Verbindung ohne Nachfrage. Das Fenster zeigt die Anschlüsse beider Geräte als
  Buchsen. Eine belegte nennt ihre Gegenstelle und ist nicht wählbar.
  (Mockup, Issues #438, #551 und #562)
- **A-4** Läuft eine Verbindung über `wifi`, ist sie eine
  WLAN-Verbindung. (Mockup)
- **A-5** Jede erlaubte Verbindung aus 4.2 und jede Kante der Presets
  muss über die Anschlüsse herstellbar sein. Ein Test prüft das für alle
  Paare und alle Presets.

## 3. Verbindungsarten

| Art | Name | Bedeutung | Linienstil |
|---|---|---|---|
| `phys` | Physisch | Kabel | durchgezogen, dick |
| `tcp` | TCP/TLS | im lokalen Netz bzw. in der TI | durchgezogen, dünn |
| `vpn` | VPN | verschlüsselter Tunnel in die TI | gestrichelt |
| `wlan` | WLAN | Funk im lokalen Netz | kurz gestrichelt |
| `inet` | Internet | offenes Netz | Strich-Punkt |
| `usb` | USB | lokale Kabelverbindung, z. B. Mobiles KT | durchgezogen, dick |
| `host` | Läuft auf | Software läuft auf einem Rechner, kein Kabel | gepunktet, dünn |

Zuordnung einer Kante zur Art, in dieser Reihenfolge (aus den
Anschlussarten der beiden Enden und der Protokolltabelle unten, keine
eigene Regel-ID):

0. beide Enden `host`: `host`
1. über `wifi` (A-4): `wlan`
2. beide Enden `tun`: `vpn`
2a. Switch oder Router ↔ TI-Gateway: `vpn` (Auslegung 2026-11-19, Issue #211 und 2026-11-23, Issue #241, unten)
   Das gilt auch für Switch oder Router ↔ Einbox-Konnektor im Rechenzentrum
   (`konrz`, Issue #645).
2b. TI-Gateway (`ti`) ↔ Gerät mit `ti`-Anschluss (Fachdienst), außer Zentrales Netz: `vpn` (Auslegung 2026-11-26, Issue #254, unten)
2c. Internet ↔ TI-Gateway (WAN): `vpn` (Auslegung 2026-11-26, Issue #256, unten)
3. ein Ende `net`: `inet`
4. beide Enden `ti`: `tcp`
5. ein Ende `usb`: `usb`
6. Kabel zwischen zwei Geräten, für die die Protokolltabelle TLS
   führt, und keines davon ist ein Netzgerät (Kategorie `lan`: Switch,
   Internet-Router, WLAN Access Point, Firewall): `tcp`, z. B.
   eHealth-KT ↔ Zugang, Primärsystem ↔ Zugang, Primärsystem ↔
   KIM-Clientmodul
7. sonst `phys`

Auslegung (2026-11-19): Verbindungen zu ZETA Guard und PoPP laufen über
das Internet und haben Art `inet` (Regel 3). Die Strecke ZETA Guard ↔
VSDM 2.0 liegt in Wirklichkeit hinter dem Zugangspunkt; sie zeigt
ebenfalls `inet`, weil das Modell keine eigene Art dafür führt.

Auslegung (2026-11-19, Issue #211, berichtigt 2026-12-23, Issue #277): Die
Praxis baut ein VPN zum Zugangsmodul des TI-Gateways auf, das beim Anbieter
steht (gemF_TI-Gateway Kap. 5.1, 5.2). Eine Kante zwischen Switch und TI-Gateway
zeigt daher den Tunnel (`vpn`, Regel 2a) und nicht das Kabel. Eine Kante
Switch ↔ Konnektor bleibt `phys`. Status: plausibel.

Auslegung (2026-11-23, Issue #241): Regel 2a gilt auch für Router ↔ TI-Gateway (LAN-Anschluss des Gateways), weil auch diese Kante das VPN der Praxis zum Gateway zeigt.

Auslegung (2026-11-26, Issue #254): Regel 2b: Der Weg des Zugangsmoduls im TI-Gateway zum Fachdienst (z. B. ePA) ist sein VPN-Tunnel; die Kante zeigt `vpn`. Ein VPN-Zugangsdienst-Knoten steht nicht im Pfad (Auslegung #241), nur die Kantenart ändert sich. Die Kante zum Zentralen Netz bleibt `tcp`: sein Anschluss „Netz“ hat die Art `ti`, Regel 4 greift, Regel 2b nimmt es aus (#241). Regel 2b gilt in allen Presets mit so einer Kante und wechselt dort von `tcp` auf `vpn`: Praxis TI 2.0 (VSDM), Krankenhaus und Klinikum (je VSDM, E-Rezept, KIM, ePA) und Hebamme mobil (ePA). Status: Vereinfachung.

Status: **Vereinfachung** (2026-11-06). Eine Kante steht für die
Strecke zwischen zwei Geräten. Ist ein Endpunkt ein Netzgerät, ist die
physische Strecke gemeint: `phys`. Verbinden zwei Endgeräte direkt, die
laut Protokolltabelle TLS sprechen, zeigt die Kante die logische
Verbindung: `tcp`. Daher weicht KT ↔ Zugang vom Mockup ab (dort Kabel):
SICCT läuft nach dem Pairing über TLS (gemSpec_KT).

Protokolle je Verbindung (Detailpanel, FR-11). „offen“ heißt: noch
nicht belegt, das Detailpanel zeigt dann nur die belegten Angaben.

| Verbindung | Protokoll und Datenformat | Netzport | TLS | Status | Quelle |
|---|---|---|---|---|---|
| eHealth-KT ↔ Zugang | SICCT, nach Pairing | 4742 | ja | bestätigt (Netzport plausibel) | gemSpec_KT, gemSpec_Kon |
| CardLink ↔ Zugang | wie Kartenterminal, im selben Netz oder gesichert angebunden, etwa per VPN (A_24852, A_24604). Das Internet liegt zwischen Smartphone und CardLink. Steht der Zugang im Rechenzentrum, siehe Auslegung 2026-11-21, Issue #221 | offen | ja | plausibel | gemSpec_eHealth-CardLink (A_24769) |
| Primärsystem, Cloud-Server ↔ Zugang | SOAP, XML. TLS ist am Zugang einstellbar (TIP1-A_5009) | 443 | ja | bestätigt (Netzport plausibel) | gemILF_PS, gemSpec_Kon |
| Primärsystem, Cloud-Server ↔ Zugang | LDAP oder LDAPS, Suche im Verzeichnisdienst über den Zugang (TIP1-A_5521) | 389, mit TLS 636 | ja | bestätigt | gemSpec_Kon |
| Mobiles KT ↔ Primärsystem oder PC | CT-API über USB | keiner | nein | bestätigt | gemSpec_MobKT |
| Zugang ↔ VPN-Zugangsdienst | IPsec (IKEv2) über das Transportnetz | UDP 500 und 4500, dazu ESP | nein (IPsec) | bestätigt | Arch, gemSpec_VPN_ZugD |
| Switch oder Router ↔ TI-Gateway | VPN der Praxis zum TI-Gateway: IPsec, TLS oder WireGuard (A_23379-01) | offen | je nach VPN | plausibel | gemF_TI-Gateway |
| Primärsystem ↔ KIM-Clientmodul | SMTP und POP3 | offen | ja | bestätigt | gemSpec_CM_KOMLE |
| KIM-Clientmodul ↔ KIM-Fachdienst | SMTP und POP3, über die Route des Zugangs | offen | ja (mTLS) | bestätigt | gemSpec_CM_KOMLE |
| TI-Messenger-Client ↔ TI-Messenger-FD | Matrix (Client-Server-API), JSON | 443 | ja | bestätigt (Netzport plausibel) | gemSpec_TI-M_Basis |
| Primärsystem ↔ E-Rezept-FD | HTTPS mit VAU, FHIR. Läuft über die Route des Zugangs, der Zugang leitet nur weiter | 443 | ja | bestätigt (Netzport plausibel) | gemILF_PS_eRp |
| Primärsystem ↔ ePA | HTTPS mit VAU, FHIR. Über die Route des Zugangs | 443 | ja | plausibel | gemILF_PS_ePA |
| Zugang ↔ VSDM-FD | SOAP (ReadVSD) über HTTPS, über den Intermediär VSDM | offen | ja | plausibel | gemSysL_VSDM, gemSpec_SST_VSDM, gemILF_PS |
| Primärsystem ↔ IDP | OAuth 2.0 und OpenID Connect, durch den VPN-Tunnel | 443 | ja | plausibel | gemSpec_IDP_FD, gemILF_PS_eRp, gemILF_PS_ePA |
| KIS ↔ RIS/LIS | HL7 v2 (außerhalb der TI) | offen | ja | plausibel | KH |

## 4. Verbindungsregeln

**Zugang** steht in diesem Abschnitt für Konnektor und TI-Gateway (Fähigkeit `zugang`). Gültig ist jede erlaubte Verbindung
in beiden Modi.

### 4.0 Prüflogik (entschieden 2026-11-03)

| Liste | Aufgabe | Entscheidet über Gültigkeit? |
|---|---|---|
| **Grundprüfungen** (4.1) | Selbstverbindung, Doppelung, Anschlüsse, Anzahl | ja |
| **Erlaubnisliste** (4.2) | erlaubte Gerätepaare | **ja, allein** für die Paarfrage |
| **Begründungsliste** (4.3) | Erklärtexte für typische Fehlversuche | nein, nur Meldungstext |
| **Ausschlüsse** (4.4) | Komponenten, die nicht gemeinsam vorkommen dürfen | ja |

Ablauf: (1) Grundprüfungen G-1, G-2, G-4 und Ausschlüsse, (2) Paar in der
Erlaubnisliste? Dann G-3 mit den Anschlussarten dieser Regel, danach
gültig. (3) Sonst abgelehnt mit dem Text der passenden Begründungsregel,
(4) ohne passende Regel mit der Meldung „Diese Verbindung gibt es in der
TI nicht: ‹Gerät A› und ‹Gerät B› werden nicht direkt verbunden.“

Auslegung (2026-11-23, Issue #232): Die allgemeine Meldung nennt beide
Geräte und keine Partnerliste. Eine Liste aller erlaubten Partner ist bei
Geräten mit vielen Partnern unlesbar und beantwortet die Frage nicht.

Ergänzt 2026-11-05:

- G-3 läuft erst nach der Paarfrage, weil die Regel festlegt, welche
  Anschlussarten zählen. Sonst käme etwa bei PVS ↔ Fachdienst die
  Meldung von G-3 statt der Begründung V-4.
- Steht ein Paar mehrfach in der Erlaubnisliste (z. B. Switch ↔ Firewall),
  gilt die Regel mit dem stärkeren Status: bestätigt vor plausibel vor
  Vereinfachung vor offen. Bei Gleichstand gilt die erste im Katalog.
- Passen mehrere Begründungsregeln, gilt die erste im Katalog.

**Konsistenztests:** Kein Paar der Erlaubnisliste darf von einer
Begründungsregel erfasst werden. Eine im Modus Einfach sichtbare
Verbindung darf nur zwischen Geräten liegen, die dort sichtbar sind.

### 4.1 Grundprüfungen

Die früheren Mockup-Regeln V-1, V-2 und V-11 sind hier als G-1 bis G-3
aufgegangen, die frühere G-5 als K-9. Ihre Nummern bleiben frei, damit
alte Verweise eindeutig bleiben.

| ID | Regel | Meldung | Status | Quelle |
|---|---|---|---|---|
| G-1 | Keine Verbindung eines Geräts mit sich selbst | Ein Gerät lässt sich nicht mit sich selbst verbinden. Wähle ein zweites Gerät. | Vereinfachung | keine (Editorregel) |
| G-2 | Keine doppelte Verbindung zwischen denselben Geräten | Diese beiden Geräte sind bereits verbunden. | Vereinfachung | keine (Editorregel) |
| G-3 | Es gibt ein freies, verträgliches Anschlusspaar (2.3) | ‹Gerät› hat keinen freien passenden Anschluss mehr. Entferne eine Verbindung oder nutze ein weiteres Gerät. | Vereinfachung | DVO |
| G-4 | Ein eHealth-KT ist mit höchstens **einem** Zugang gepairt (ein zusätzliches Wartungs-Pairing nach gemSpec_KT Kap. 2.5.2.4 ist nicht modelliert) | Ein Kartenterminal arbeitet immer nur mit einem Konnektor zusammen. Entferne zuerst die vorhandene Verbindung. | bestätigt | gemSpec_KT |

### 4.2 Erlaubnisliste

Verbindungen gelten in beide Richtungen.

Angaben wie „Router-LAN“, „Router (WAN)“ oder „Zugang (WAN)“ meinen
Anschlussarten: LAN ist `eth`, WAN ist `wan` (2.1). Der Katalog hält sie je
Regel in `kinds` fest. Ohne Angabe zählt jedes verträgliche Anschlusspaar
(A-2), etwa für KT, PVS oder Switch am Zugang.

**Kartenterminals**

| Von | Nach | Status | Quelle |
|---|---|---|---|
| eHealth-KT | Zugang | bestätigt | gemSpec_KT, gemSpec_Kon |
| eHealth-KT | Switch, Router-LAN | bestätigt (KT im LAN) | gemSpec_KT, DVO |
| eHealth-CardLink | Zugang | bestätigt (verhält sich wie ein Kartenterminal) | gemSpec_eHealth-CardLink (A_24769) |
| eHealth-CardLink | Internet | bestätigt (Dienst im Internet) | FP eHealth-CardLink, gemSpec_eHealth-CardLink (A_24600) |
| Mobiles KT | PVS, KIS, AVS, Pflege (logisch `app`; Kurzweg im Modus Einfach, zur Datenübergabe) | bestätigt | gemSpec_MobKT |
| Mobiles KT | PC (USB) | bestätigt | gemSpec_MobKT |
| Standardkartenleser | PC (USB) | plausibel | gemSpec_PoPP_Service, gemSpec_VSDM_2 |

**Primärsysteme und Clients**

| Von | Nach | Status | Quelle |
|---|---|---|---|
| PVS, KIS, AVS, Pflege | Zugang | bestätigt | gemILF_PS, KH, gemSpec_Kon, gemILF_PS_eRp |
| PC, Server | Switch, Router-LAN | bestätigt | DVO (Kap. 4.2.1) |
| PVS, KIS, AVS, Pflege, RIS, LIS | PC, Server, Cloud-Server, Dienst-Smartphone (läuft auf) | Vereinfachung | gemILF_PS |
| PC | Cloud-Server (Zugriff über das Internet, SaaS) | Vereinfachung | gemILF_PS |
| Cloud-Server | Internet | Vereinfachung (Issue #221) | CGM_ManagedTI, Concat_TIaaS |
| Cloud-Server (LAN) | TI-Gateway (LAN), nicht Konnektor, nicht Switch | Vereinfachung (Issue #221) | CGM_ManagedTI, Concat_TIaaS, gemF_TI-Gateway |
| TI-Gateway (WAN) | Internet, nur TI-Gateway, nicht Konnektor | Vereinfachung (Issue #221) | gemF_TI-Gateway, Arch |
| Visite-Tablet | Access Point, Router-WLAN | plausibel | KH |
| Dienst-Smartphone | Internet (Mobilfunk, Issue #254) | plausibel | Info_VSDM2_ZETA_PoPP, gemSpec_ZETA |
| RIS, LIS | KIS (HL7-Schnittstelle) | plausibel | KH |
| PVS, KIS, AVS, Pflege | KIM-Clientmodul | bestätigt | gemSpec_CM_KOMLE, gemSpec_FD_KOMLE |
| KIM-Clientmodul | Zugang | bestätigt | gemSpec_CM_KOMLE, gemSpec_FD_KOMLE |
| TI-Messenger-Client | TI-Messenger-FD (direkt) | Vereinfachung: in Wirklichkeit über das Internet | gemSpec_TI-M_Basis |
| TI-Messenger-Client | Internet | plausibel | gemSpec_TI-M_Basis |

**Lokales Netz**

| Von | Nach | Status | Quelle |
|---|---|---|---|
| Switch | Switch, Router-LAN, Access Point, Firewall | plausibel | DVO |
| Switch | Zugang | bestätigt | DVO, Betriebsarten |
| Router (WAN) | Internet | bestätigt | Betriebsarten, gemSpec_Kon (TIP1-A_4736-02) |
| Firewall | Router-LAN, Switch | bestätigt (Parallelbetrieb) | Betriebsarten |
| Firewall | Zugang | plausibel (die Quelle fordert die Firewall, nennt aber keinen Platz direkt am Zugang) | Betriebsarten |

**Zugang zur TI**

| Von | Nach | Status | Quelle |
|---|---|---|---|
| Zugang (WAN) | Router (Weg ins Internet, im Reihenbetrieb zwischen LAN und Router) | bestätigt | Betriebsarten, gemSpec_Kon |
| Zugang | VPN-Zugangsdienst (direkt, über `tun`; Auslegung 2026-11-21, Issue #221: nur `tun` an `tun`, damit der WAN-Anschluss des Zugangs für das Internet frei bleibt) | Vereinfachung: in Wirklichkeit über Router und Internet | Arch, gemSpec_Kon (TIP1-A_4778), gemSpec_VPN_ZugD |
| VPN-Zugangsdienst | Internet | bestätigt | Arch |
| VPN-Zugangsdienst | Zentrales Netz | bestätigt | Arch |
| VPN-Zugangsdienst | VSDM, E-Rezept, KIM, ePA, IDP (direkt) | Vereinfachung: in Wirklichkeit über das Zentrale Netz | Arch |
| TI-Gateway (`ti`) | Zentrales Netz (Auslegung 2026-11-23, Issue #241) | Vereinfachung | gemF_TI-Gateway, Arch |
| TI-Gateway (`ti`) | VSDM, E-Rezept, KIM, ePA, IDP (direkt, ohne VPN-Zugangsdienst; Auslegung 2026-11-23, Issue #241) | Vereinfachung: in Wirklichkeit über das Zentrale Netz | gemF_TI-Gateway, Arch |
| Router-LAN | TI-Gateway (LAN; Auslegung 2026-11-23, Issue #241) | Vereinfachung | gemF_TI-Gateway |

**Zentrales Netz, Dienste und Versicherte**

| Von | Nach | Status | Quelle |
|---|---|---|---|
| Zentrales Netz | DNS, NTP, VZD, TSL/OCSP, KSR, VSDM, E-Rezept, KIM, ePA, IDP | bestätigt | gemSpec_Net, Arch |
| KIM-Fachdienst | Krankenkasse | plausibel (Krankenkasse hat eigenen KIM-Zugang) | KIM-DK, PM eAU, gemSpec_FD_KOMLE |
| Verzeichnisdienst (FHIR-Directory) | Internet (Issue #280; Wege der TI 1.0 laufen weiter über den Zugang) | bestätigt | gemSpec_VZD_FHIR_Directory, gemSpec_eRp_FdV (Kap. 5.1.6) |
| E-Rezept-FD, ePA, IDP, sektoraler IDP, PoPP, TI-Messenger-FD | Internet | bestätigt | gemSpec_eRp_FdV, gemSpec_IDP_Sek, gemSpec_PoPP_Service, gemSpec_TI-M_Basis, gemSpec_TI-Messenger-FD |
| E-Rezept-App | E-Rezept-FD (direkt) | Vereinfachung: in Wirklichkeit über das Internet | gemSpec_eRp_FdV |
| ePA-App | ePA (direkt) | Vereinfachung: in Wirklichkeit über das Internet | gemSpec_Aktensystem_ePAfueralle |
| E-Rezept-App, ePA-App | Internet, sektoraler IDP | bestätigt | gemSpec_eRp_FdV, gemSpec_IDP_Sek |

**TI 2.0**

| Von | Nach | Status | Quelle |
|---|---|---|---|
| Internet | ZETA Guard | bestätigt | gemSpec_ZETA, Info_VSDM2_ZETA_PoPP, gemSpec_PoPP_Service (Kap. 2.3) |
| Internet | IDP (für die E-Rezept-App) | bestätigt | gemSpec_IDP_FD, gemSpec_ZETA, gemSpec_eRp_FdV (Kap. 3.2, 5.1.6) |
| ZETA Guard | VSDM 2.0 | bestätigt | gemSpec_ZETA (Kap. 5.18), Info_VSDM2_ZETA_PoPP, gemSpec_VSDM_2 (Kap. 4.2) |

Internet ↔ PoPP steht schon in der Zeile der Dienste mit Internetzugang
(oben), Internet ↔ IDP ist die Zeile in der Tabelle. Auslegung (2026-11-19): ZETA Guard und PoPP sind ohne VPN über
das Internet erreichbar (gemSpec_ZETA, gemSpec_PoPP_Service,
Infoveranstaltung VSDM 2.0 vom 16.09.2025). Daher brauchen sie keinen
Zugang und kein Zentrales Netz. Das Detail steht nur in Entwurfsständen
und Folien, darum „plausibel“.

Der PoPP-Service hat keine direkte Verbindung zum Primärsystem. Er ist
über Router und Internet erreichbar (ZETA, TI 2.0). In v1 hat er keinen
eigenen Ablauf.

### 4.3 Begründungsliste

Frühere Regeln V-3 und V-13 betreffen Karten. Sie stehen jetzt als K-8
und K-6 in Abschnitt 5.

| ID | Fehlversuch | Meldung | Status | Quelle |
|---|---|---|---|---|
| V-4 | Primärsystem (PVS, KIS, AVS, Pflege, PC, Server, Cloud-Server, Tablet, Dienst-Smartphone, RIS, LIS) direkt an Fachdienst oder zentralen Dienst (TI-Messenger und sektoraler IDP: V-22) | Ein Primärsystem lässt sich nicht direkt mit einem Fachdienst verbinden. Der Weg in die TI führt über Konnektor oder TI-Gateway. | bestätigt | Arch, gemILF_PS, gemILF_PS_eRp, gemILF_PS_ePA |
| V-5 | Kartenterminal oder Standardkartenleser direkt an Fachdienst | Kartenterminals sprechen nie direkt mit einem Fachdienst. Der Weg führt über Konnektor oder TI-Gateway. Mobiles Kartenterminal und Standardkartenleser gehören an den PC. | bestätigt | gemSpec_KT, Arch |
| V-6 | Primärsysteme (auch Dienst-Smartphone) untereinander außerhalb der erlaubten Paare | Diese Systeme werden nicht direkt verbunden. PC und Server verbindest du über den Switch, das Visite-Tablet über den Access Point. | plausibel | gemILF_PS, KH |
| V-7 | Lokales Netz direkt an Fachdienst (TI-Messenger: V-22) | Das lokale Netz erreicht Fachdienste nur über Konnektor oder TI-Gateway. Verbinde den Fachdienst nicht mit einem Netzgerät. | bestätigt | Arch |
| V-8 | Switch oder Access Point an VPN-Zugangsdienst oder Internet | Nur der Router führt ins Internet. Verbinde den Switch mit dem Router und den Access Point mit dem Switch. | plausibel | Betriebsarten |
| V-9 | Fachdienste untereinander | Fachdienste werden nicht direkt miteinander verbunden. Sie sind über das Zentrale Netz oder das Internet erreichbar. | bestätigt | Arch, gemSpec_PoPP_Service, gemSpec_TI-Messenger-FD |
| V-10 | Konnektor an TI-Gateway | Konnektor und TI-Gateway kommen in diesem Lernmodell nicht im selben System vor. Entferne eines der beiden Geräte. | Vereinfachung | siehe X-1 |
| V-12 | Primärsystem (auch Dienst-Smartphone) oder Kartenterminal direkt an VPN-Zugangsdienst | Den VPN-Tunnel zum VPN-Zugangsdienst baut der Konnektor auf. Verbinde den VPN-Zugangsdienst mit dem Konnektor. | bestätigt | Arch, gemSpec_VPN_ZugD |
| V-14 | Mobiles KT an Zugang oder Netzwerk | Das mobile Kartenterminal arbeitet ohne Netz, etwa beim Hausbesuch. Verbinde es per USB mit einem Arbeitsplatz-PC. | bestätigt | gemSpec_MobKT |
| V-15 | Versicherten-App an Zugang oder Primärsystem | Versicherte nutzen ihre Apps über das Internet, nicht über das Netz der Praxis. Verbinde die App mit dem Internet. | bestätigt | gemSpec_eRp_FdV |
| V-16 | Zentrale Dienste direkt ins lokale Netz | Zentrale Dienste der TI liegen im Zentralen Netz und sind nur über Konnektor oder TI-Gateway erreichbar. | bestätigt | Arch, gemSpec_Net |
| V-17 | Zugang an Zugang | Mehrere Konnektoren einer Einrichtung arbeiten unabhängig voneinander. Verbinde sie nicht miteinander, sondern jeden mit dem lokalen Netz. | plausibel | gemSpec_Kon |
| V-18 | Kartenterminal oder Standardkartenleser untereinander | Kartenterminals werden nicht hintereinander geschaltet. Verbinde das eHealth-Kartenterminal mit dem Switch, mobiles Kartenterminal und Standardkartenleser mit dem PC und CardLink mit dem Internet. | plausibel (indirekt, TIP1-A_3067) | gemSpec_KT |
| V-19 | TI-Messenger-FD an VPN-Zugangsdienst oder Zentrales Netz | Der TI-Messenger läuft über das Internet, nicht über den VPN-Zugangsdienst. Verbinde seinen Fachdienst mit dem Internet. | plausibel | gemSpec_TI-M_Basis |
| V-20 | Router an Router | Eine Einrichtung hat in diesem Modell einen Internet-Router. Verbinde weitere Netzgeräte mit dem Switch. | Vereinfachung | DVO |
| V-21 | Primärsystem (PVS, KIS, AVS, Pflege, PC, Server, Cloud-Server, Tablet, Dienst-Smartphone, RIS, LIS), Kartenterminal (auch mobil, CardLink, Standardkartenleser) oder Gerät des lokalen Netzes (Switch, Router, Access Point, Firewall) direkt an ZETA Guard, PoPP-Service oder VSDM 2.0 | Dienste der TI 2.0 erreicht kein Gerät der Einrichtung direkt, sondern nur über Router und Internet. | plausibel | gemSpec_ZETA, Info_VSDM2_ZETA_PoPP, gemSpec_PoPP_Service, gemSpec_VSDM_2 |
| V-22 | Primärsystem (wie V-4) oder Gerät des lokalen Netzes (Switch, Router, Access Point, Firewall) direkt an TI-Messenger-Fachdienst oder sektoralen IDP | TI-Messenger-Fachdienst und sektoralen IDP erreicht kein Gerät der Einrichtung direkt, sondern nur über Router und Internet. | bestätigt | gemSpec_TI-Messenger-FD, gemSpec_IDP_Sek |

### 4.4 Ausschlüsse

| ID | Regel | Status | Quelle |
|---|---|---|---|
| X-1 | Konnektor (`kon`, `konrz`) und TI-Gateway nicht im selben System. Ein System bildet eine Einrichtung mit einem Zugangsweg ab. Mehrere Einrichtungen mit unterschiedlichem Zugang stehen in getrennten Systemen auf derselben Canvas | Vereinfachung: die gematik beschreibt das TI-Gateway als Alternative zum Konnektor, ein Verbot beider nebeneinander steht dort nicht | FP Konnektor/TI-Gateway, gemF_TI-Gateway |

**Auslegung (2026-11-21, Issue #229):** Ein System umfasst alle Geräte, die über Kanten zusammenhängen. Es trennt sich an Internet, VPN-Zugangsdienst, Zentralem Netz und ZETA Guard (Begründung der Trennung am VPN: Abschnitt 4.2, Zugang ↔ VPN-Zugangsdienst ist eine Vereinfachung). X-1 gilt je System, nicht je Canvas: Praxis mit Konnektor und Rechenzentrum mit TI-Gateway lassen sich am selben Internet und VPN verbinden. V-10 und V-17 verbieten nur die direkte Kante, unabhängig vom System. Zwei Konnektoren im selben System bleiben erlaubt. P-32 meldet einen Befund je System. `web`- und `host`-Kanten vereinigen die Systeme: Ein Praxis-PC mit Internet-Zugriff am Cloud-Server mit Gateway bildet mit dem Konnektor ein System (X-1); wer getrennte Systeme will, verbindet über Router und Internet. Kartenterminals (Rolle end) vermitteln im Check P-32 keine Systemgrenze, beim Verbinden zählen sie als Brücke (Vereinfachung, konservativ). Status: Vereinfachung.

## 5. Karten

Karten sind keine Knoten. Diese Regeln ersetzen für Karten die
Verbindungsregeln aus Abschnitt 4.

| ID | Regel | Meldung bei Verstoß | Status | Quelle |
|---|---|---|---|---|
| K-1 | Karten stecken nur in Geräten mit der Fähigkeit `cardSlots` (eHealth-KT, mobiles KT); das HSM-B ausgenommen (K-10). Je Gerät eine Karte pro Kartenart | keine | Vereinfachung (Anzahl der Slots ist herstellerabhängig) | gemSpec_KT, gemSpec_MobKT |
| K-2 | „Karte stecken“ legt eine neue Karte einer Art an, die im Gerät noch fehlt. Der Kartenvorrat ist unbegrenzt. „Karte ziehen“ entfernt die Karte | Alle Kartenarten stecken bereits in diesem Kartenterminal. | Vereinfachung | gemSpec_KT |
| K-3 | Jede Karte hat ein Ablaufdatum (Zertifikatslaufzeit). Verglichen wird mit dem Simulationsdatum der Topologie (`simDate`), nicht mit der echten Uhr. Eine abgelaufene Karte zählt als nicht gesteckt (Vereinfachung: in Wirklichkeit bleibt sie gesteckt, die Nutzung scheitert an der Zertifikatsprüfung) | ‹Karte› ist seit ‹Datum› abgelaufen. | bestätigt | gemSpec_PKI |
| K-4 | HBA und SMC-B müssen per PIN freigeschaltet sein („erhöhter Sicherheitszustand“), sonst schlagen PIN-pflichtige Aktionen fehl | ‹Karte› ist nicht freigeschaltet. Stecke die Karte neu und wähle „per PIN freigeschaltet“. | bestätigt | gemILF_PS_AMTS, gemILF_PS |
| K-5 | Die SMC-B ist im Infomodell einem Mandanten zugeordnet und steckt dauerhaft | keine | bestätigt („steckt dauerhaft“ plausibel) | gemILF_PS, gemSpec_Kon |
| K-6 | Geräte mit der Fähigkeit `nfcCard` (CardLink, Versicherten-Apps, Dienst-Smartphone) lesen nur die eGK, mit CAN. „Ohne PIN“ gilt für CardLink (A_24593), die E-Rezept-App nutzt für die Anmeldung eGK und PIN | ‹Gerät› liest per NFC nur die eGK (bei CardLink: „, ohne PIN“). HBA und SMC-B gehören in ein stationäres Kartenterminal. | bestätigt | gemSpec_eHealth-CardLink, gemSpec_eRp_FdV |
| K-7 | Die eGK-PIN dient als Einwilligung für eMP/AMTS, sofern die versicherte Person sie nicht abgeschaltet hat (Feld `pinActive` an der eGK) | Für den Medikationsplan ist die PIN der eGK nötig. | bestätigt | gemILF_PS_AMTS, gemSpec_Kon |
| K-8 | Karten gehören nie an Konnektor, Primärsystem oder Fachdienst; das HSM-B steckt im TI-Gateway (K-10) | Smartcards werden in ein Kartenterminal gesteckt, die eGK liest auch ein NFC-Gerät oder ein Standardkartenleser. In Konnektor, Primärsystem oder Fachdienst gehören sie nie. | bestätigt | Arch, gemSpec_Kon |
| K-9 | Eine Karte steckt in genau einem Gerät | Diese Karte steckt bereits in einem anderen Kartenterminal. Entferne sie dort zuerst. | bestätigt (physisch) | gemSpec_KT |
| K-10 | Das HSM-B steckt nur in einem Gerät mit der Fähigkeit `hsmSlot` (TI-Gateway), dort steckt nur das HSM-B (andere Karten: „Im TI-Gateway steckt nur das HSM-B.“). Es hat keinen PIN-Zustand (K-4 gilt nicht), ein Aktivierungscode gibt es frei (gemF_Personalisierung_HSM-B A_23731). Es ist genau einer Software zugeordnet (Kartenfeld `software`, Vereinfachung: in Wirklichkeit einem Mandanten und einer oder mehreren Konnektor-Instanzen). Darstellung: „im TI-Gateway · für ‹Software›“ | Das HSM-B steckt nur im TI-Gateway. | plausibel | gemF_TI-Gateway, Info_VSDM2_ZETA_PoPP |
| K-11 | Nach drei falschen Eingaben ist die PIN von HBA oder SMC-B gesperrt (Feld `pinBlocked`, geht `unlocked` vor). Die Karte bleibt gesteckt, PIN-pflichtige Aktionen schlagen fehl. Entsperrt wird mit der PUK | ‹Karte›: Die PIN ist nach drei Fehlversuchen gesperrt. In Wirklichkeit entsperrt sie die PUK. Stecke hier die Karte neu, ohne „PIN gesperrt“ zu wählen. | bestätigt | gemSpec_HBA_ObjSys_G2_1 (Card-G2-A_2069), gemSpec_SMC-B_ObjSys_G2_1 (Card-G2-A_2171), gemSpec_Kon (TIP1-A_4569-02) |
| K-12 | Eine gesperrte Karte (Feld `revoked`) hat ein Zertifikat, das OCSP als gesperrt meldet. Sie zählt wie eine abgelaufene als nicht gesteckt, auch bei Aktionen ohne Netz (Vereinfachung) | ‹Karte› ist gesperrt, OCSP meldet das Zertifikat als ungültig. | bestätigt | gemF_Highspeed-Konnektor (A_23444), gemSpec_Kon (TIP1-A_4579-02) |
| K-13 | Der Standardkartenleser (Fähigkeit `egkReader`) liest nur die eGK. Er zählt nur für den PoPP-Token und nur am Rechner, an dem er per USB hängt. SMC-B oder HSM-B bleibt nötig | ‹Gerät› liest nur die eGK. HBA und SMC-B gehören in ein eHealth-Kartenterminal. | bestätigt | gemSpec_PoPP_Service (Kap. 2.3.2.1), gemSpec_VSDM_2 (Kap. 2.1.7) |
| K-14 | SMC-B und HSM-B tragen eine Einrichtungsart (Feld `institution`, in Wirklichkeit die professionOID im Zertifikat). Ist sie für eine Aktion nicht zugelassen (Tabelle unten), ist die Aktion gesperrt. Ohne Angabe schränkt die Karte nichts ein (Vereinfachung) | ‹Karte› „‹Einrichtungsart›“ ist für ‹Aktion› nicht zugelassen (‹Fundstelle›). | bestätigt | gemSpec_VSDM_2, gemSpec_FD_eRp, gemSpec_Aktensystem_ePAfueralle |

Auslegung (2026-12-23, Issue #285): Eine per NFC gelesene eGK trägt im Modell
immer `pinActive` „nein“, auch in der E-Rezept-App. Das Feld steht nur für die
Einwilligung zum Medikationsplan (K-7), und die braucht ein Kartenterminal.
Status: Vereinfachung.

Auslegung (2026-12-23, Issue #286): Beide Zustände wählt man beim Stecken, in
beiden Modi. Zum Entsperren oder Tauschen zieht man die Karte und steckt sie neu.
Eine gesperrte PIN meldet P-22, eine gesperrte Karte nur die gesperrte Aktion.
Die eGK hat im Modell keine gesperrte PIN, das HSM-B hat keine PIN (K-10).

Auslegung (2026-12-23, Issue #283): Der Standardkartenleser hängt nur am
Arbeitsplatz-PC. Das Protokoll am USB-Anschluss nennen die Quellen nicht, daher
fehlt er in der Tabelle „Protokolle je Verbindung“. Eine eGK im Leser genügt nicht für die
VSDM-Prüfung über den Konnektor. Stecken eGK in Leser und Terminal, fragt die App.

Auslegung (2026-12-24, Issue #375), Einrichtungsart: Wählbar sind Arztpraxis,
Zahnarztpraxis, Psychotherapie, Krankenhaus, Vorsorge und Rehabilitation,
öffentliche Apotheke, Krankenhausapotheke, Pflege, Geburtshilfe und
Physiotherapie. Rettungsdienst, Kostenträger und weitere fehlen (Vereinfachung).
Die Zulassungen stehen in `institutions.json`:

| Aktion | Zugelassen | Quelle |
|---|---|---|
| VSDM-2.0-Prüfung | Arzt, Zahnarzt, Psychotherapie, Krankenhaus, beide Apothekenarten | gemSpec_VSDM_2 (A_26743) |
| E-Rezept ausstellen | Arzt, Zahnarzt, Psychotherapie, Krankenhaus, Reha | gemSpec_FD_eRp (A_19018-01, A_19022-01) |
| E-Rezept einlösen, zurückgeben, Quittung abrufen | beide Apothekenarten | gemSpec_FD_eRp (A_19166-02, A_19170-02, A_19230-01) |
| eAU und Befund in die ePA hochladen | Arzt, Zahnarzt, Psychotherapie, Krankenhaus, Reha | gemSpec_Aktensystem_ePAfueralle (A_19303-26) |
| Medikationsliste, Dokument der Pflege, ePA über TI-Gateway | alle außer Krankenhausapotheke | gemSpec_Aktensystem_ePAfueralle (A_23941-01) |

Alle übrigen Aktionen schränkt die Einrichtungsart nicht ein. Für KIM und den
PoPP-Service ist keine Einschränkung belegt. Bei VSDM 1.0 und Reha widersprechen
sich die Quellen: gematik.de/rehabilitation nennt VSDM als wichtige Anwendung, in
der Rollenliste Tab_SST_VSDM_65 (gemSpec_SST_VSDM) fehlt Reha. Die App sperrt
VSDM 1.0 deshalb nicht. Stecken mehrere SMC-B oder HSM-B, genügt eine
zugelassene. Die Sperre nennt die App vor allen anderen fehlenden Bedingungen,
weil kein anderer Schritt sie behebt.

Darstellung: Eine gesteckte Karte erscheint als Chip im Terminal mit der
Beschriftung „gesteckt · ISO 7816“, eine per NFC gelesene eGK mit
„NFC · ISO 14443, CAN“ (gemSpec_KT, gemSpec_eHealth-CardLink).

## 6. Aktionen und Voraussetzungen

### 6.0 Pfadregel

Ein **TI-Pfad** hat immer diese Rollenfolge:

Auslöser → lokale Netzgeräte und Arbeitsplatz (beliebig viele) → **Zugang**
→ Router und Internet (beliebig viele) → **VPN-Zugangsdienst** →
Zentrales Netz (optional) → **Dienst**

**TI-Gateway-Pfad** (Auslegung 2026-11-23, Issue #241): Das TI-Gateway
erreicht die TI direkt, ohne VPN-Zugangsdienst: Auslöser → LAN → Router →
**TI-Gateway** → Zentrales Netz (optional) → **Dienst**. Jedes TI-Gateway
hängt über eine eigene Kante Router ↔ TI-Gateway (LAN-Anschluss) am Router;
diese Kante ist der Transportweg des Kartenterminals. Beim Konnektor bleibt
Kartenterminal → Switch → Konnektor unverändert, der VPN-Pfad oben gilt für
ihn weiter. Alte Dateien mit Gateway und VPN-Zugangsdienst laden ohne Warnung.
Das Zugangsmodul ist Teil des TI-Gateways. Offen: Bei mehreren Praxen an einem
Gateway trennt das Modell fremde Praxen noch nicht. Quelle: gemF_TI-Gateway.
Status: Vereinfachung.

**Dienst-Smartphone → TI-Gateway** (Auslegung 2026-11-26, Issue #254): Das
Dienst-Smartphone erreicht ein TI-Gateway über das Internet (Gerät →
Internet → TI-Gateway-WAN) und nutzt es als **Zugang** zur TI 1.0: Gerät →
Internet → TI-Gateway → Dienst (z. B. ePA), ohne VPN-Zugangsdienst wie beim
TI-Gateway-Pfad oben; der letzte Abschnitt ist der VPN-Tunnel des
Zugangsmoduls. Nur über die WAN-Kante des Gateways am Internet, nicht über das
LAN einer Praxis. **Auslegung (2026-11-26, Issue #256):** Das Smartphone
bleibt ein gleichberechtigter Weg: Es hängt direkt am Internet, weil es nicht
stationär ist. Stationäre Systeme (Praxis- oder Krankenhaus-PS) erreichen ein
Gateway im Rechenzentrum immer über Switch, Router und Internet, ohne
zusätzliche Komponente. Ab dem Internet läuft immer ein VPN zum Gateway,
das Internet ist nur das Transportmedium; die Kante Internet ↔ Gateway-WAN
zeigt daher `vpn` (Regel 2c, ersetzt `inet` aus Auslegung 2026-11-21, Issue
#221, für diese Kante). Das Gateway
ist auch Ziel der Signatur mit dem HSM-B. Status: Vereinfachung.

**TI-2.0-Pfad** (ZETA-Anmeldung, PoPP, VSDM 2.0): Primärsystem oder Rechner
→ LAN → Router und Internet (beliebig viele) → **ZETA Guard** → Dienst.
Ohne VPN-Zugangsdienst und ohne Zentrales Netz. Der Weg darf über den Zugang
führen, muss es aber nicht. Karten im eHealth-Kartenterminal erreicht das
Primärsystem auch hier nur über seinen Zugang (#274). Der VPN-Pfad oben gilt
unverändert.

- Wege im VPN-Pfad, die den Zugang oder den VPN-Zugangsdienst auslassen,
  zählen nicht als TI-Pfad, auch wenn sie über das Internet zum Dienst
  führen. Im TI-2.0-Pfad ist der Zugang auf dem Netzweg optional, der ZETA
  Guard nicht.
- Wege nur über das Internet gelten ausschließlich für
  Versicherten-Apps, TI-Messenger, CardLink und PoPP, und zwar nur für
  diese Paare (Vereinfachung, abgeleitet aus 4.2):
  E-Rezept-App ↔ E-Rezept-Dienst, IdP, sektoraler IdP ·
  ePA-App ↔ ePA-Dienst, sektoraler IdP ·
  TI-Messenger-Client ↔ TI-Messenger ·
  CardLink, Kartenterminal ↔ sein Zugang (im Rechenzentrum, über den Cloud-Server, #221) · jeder Auslöser ↔ PoPP.
- Hinter dem Zugang führt das Internet nur in die eigenen Netzgeräte des
  auslösenden Arbeitsplatzes zurück, nie in fremde Router (Terminal einer anderen Einrichtung
  am selben Internet, #221).
- **Mehrere Zugänge im Netz:** Ein Kartenterminal gehört zu dem Zugang,
  mit dem es gepairt ist (`pairedWith` in der TerminalConfig). Bei einer
  direkten Verbindung ist das der verbundene Zugang. Fehlt beides und gibt
  es im Netz nur einen Zugang, gehört das Kartenterminal zu diesem
  (Vereinfachung, etwa für ein KT am Switch ohne Pairing). Dasselbe gilt
  für CardLink.
- Fehlt Pairing und direkte Verbindung, sucht der Fallback „einziger
  Zugang“ zuerst im System des Terminals und erst, wenn dort keiner steht,
  auf der ganzen Canvas (#229). Eine Canvas mit Cloud-PVS-Praxis ohne
  Pairing und einer Konnektor-Praxis meldet daher P-5 am Kartenterminal, bis es
  mit dem Gateway gepairt ist (gewollt).
- Ein Pairing mit einem Zugang außerhalb des Systems des Terminals gilt
  nicht, wenn das System einen eigenen Zugang hat (#229). Das Formular
  paart ein neues Terminal mit dem einzigen Zugang der Canvas; stünde später
  ein zweites System daneben, bliebe das Terminal sonst an dessen Zugang
  hängen. Hat das System keinen Zugang (Cloud-PVS-Praxis), gilt das Pairing.
- Ein TI-Gateway muss nicht per LAN am Cloud-Server hängen. Hängt es nur
  mit seinem WAN am Internet, erreicht Cloud-Software (und der Arbeitsplatz,
  der sie nutzt) es über das Internet, sofern ihr System keinen eigenen
  Zugang hat (#229). Dasselbe gilt für den Weg des Kartenterminals. Ein
  Gateway am Cloud-Server behält den Weg über den Cloud-Server (#221).
- Ein eHealth-KT erreicht seinen Zugang über das Internet nur über einen
  Cloud-Server (#221). Ein Auslöser mit eigenem Zugang im System nutzt
  keinen Cloud-Server hinter dem Internet (#229).
- **Mehrere passende Karten:** Es zählt das Terminal, das dem
  Arbeitsplatz des Auslösers zugeordnet ist (P-29). Gibt es keine
  Zuordnung, fragt die App, welches Terminal genutzt wird.

Auslegung (2026-12-23, Issue #274, ersetzt #215): ZETA Guard und PoPP-Service
sind über Router und Internet erreichbar, ohne VPN. SMC-B und eGK im
eHealth-Kartenterminal nutzt das Primärsystem aber auch bei TI 2.0 nur über
Konnektor oder TI-Gateway: Der Konnektor übernimmt die Kommunikation mit den
Kartenterminals (gemILF_PS Kap. 2), das Terminal nimmt nur Gegenstellen an, die
sich als Konnektor ausweisen (gemSpec_KT A_22456), und die Signatur mit der
SMC-B läuft über Konnektor oder TI-Gateway (gemSpec_ZETA Kap. 3.3). Liest das
Dienst-Smartphone die eGK per NFC, braucht es kein Kartenterminal. Ein
Internet-Auslöser (Apps) erreicht ZETA weiterhin nicht. PoPP bleibt in der
Paarliste. Das Pfadziel hinter dem ZETA Guard ist nicht auf VSDM 2.0
beschränkt, die Erlaubnisliste (4.2) legt es fest. Status: plausibel.

Auslegung (2026-11-21, Issue #221): Cloud-Software im Rechenzentrum. Das
Internet zwischen Praxis und Rechenzentrum zählt zum Weg vor dem Zugang:
Auslöser → LAN → Router → Internet → Cloud-Server → TI-Gateway (Zugang) →
Internet → VPN-Zugangsdienst → …. Der Cloud-Server führt ins LAN des
Rechenzentrums zurück, das Internet davor ist kein Weg hinter den Zugang.
TI 2.0 geht von der Cloud-Software über Internet zu ZETA Guard und
PoPP-Service. Das Kartenterminal in der Praxis erreicht seinen Zugang im
Rechenzentrum über Router, Internet und Cloud-Server (LAN-Anschluss des
Gateways), nicht über das WAN des Gateways; der Gegenweg PC → Gateway →
Kartenterminal läuft ebenso. CardLink verhält sich wie das Kartenterminal. Hinter dem Internet sucht die Software-Zuordnung
(Arbeitsplatz → Cloud-Server) nicht weiter und betritt keine fremden Router.
Status: Vereinfachung nach Arch und gemILF_PS (Cloud: CGM_ManagedTI,
Concat_TIaaS).

Auslegung (2026-11-21, Issue #226, angepasst mit #274): Läuft das
Primärsystem in der Cloud, läuft der Verkehr zwischen Zugang (K) und
Kartenterminal über den Cloud-Server: Kartenterminal ↔ TI-Gateway über Router,
Internet und Cloud-Server, auch wenn der WAN-Anschluss des Gateways am Internet
hängt. Ein Gateway am Cloud-Server nutzt sein WAN nicht für den Weg zum
Terminal. Das gilt für TI 1.0 und TI 2.0.
Eigen sind die Netzgeräte der Praxis des auslösenden Arbeitsplatzes (der
Rechner, der die Aktion auslöst), nicht die der Cloud-Software, die mehrere
Praxen bedient. Fremde Praxen am selben Internet bleiben außen vor.
Status: Vereinfachung.

Auslegung (2027-01-01, Issue #644, ersetzt für diesen Fall #221 und #226):
Hängt das TI-Gateway mit seinem WAN am Internet, erreicht das Kartenterminal es
über den Router der Praxis per VPN, nicht über den Cloud-Server
(gemF_TI-Gateway Kap. 5.1 und 5.2). Der Cloud-Server behält seinen eigenen
Zugang zum Gateway (Kap. 5.3.1, A_26391). Ohne WAN-Kante bleibt der Weg über
den Cloud-Server. Status: plausibel.

### 6.1 Bausteine der Voraussetzungen

| Baustein | Bedingung | Quelle |
|---|---|---|
| **Zugang** | Ein Zugang ist vom Auslöser aus nach 6.0 erreichbar und nicht ausgefallen | Arch |
| **TI** | Der Zugang hat einen Weg zum VPN-Zugangsdienst (direkt oder über Router und Internet). Beim TI-Gateway entfällt die Bedingung (Issue #241) | Arch |
| **Karte X** | Karte steckt in einem Terminal dieses Zugangs, ist zum `simDate` gültig (K-3) und, bei HBA/SMC-B, freigeschaltet (K-4). Eine per NFC gelesene eGK steckt im Auslöser selbst und braucht keinen Zugang. Bei den beiden CardLink-Aktionen (6.3, 6.5) zählt nur die eGK am CardLink (Auslegung #508). Für den PoPP-Token zählt auch die eGK im Standardkartenleser am Auslöser (K-13) | gemSpec_KT, gemILF_PS |
| **Dienst X** | Dienst X ist über einen TI-Pfad erreichbar | Arch |
| **HSM-B** | Ein gültiges HSM-B (K-3) steckt in einem TI-Gateway, ist einer Software des Auslösers zugeordnet (K-10), und das Gateway ist als Zugang erreichbar (6.0, nicht ausgefallen) | gemF_TI-Gateway, Info_VSDM2_ZETA_PoPP (plausibel) |
| **Prüfungsnachweis** | VSDM-Prüfung mit eGK und SMC-B über die TI ist möglich, der VSDM-Fachdienst ist erreichbar | gemSysL_VSDM, FP eHealth-CardLink |
| **KIM-Nachricht** | Auf dem KIM-Fachdienst liegt eine Nachricht an eine Software des Auslösers oder eine Nachricht ohne Ziel, deren Absender keine Software des Auslösers ist. Stand in der Topologie: `tokens.mails` (Absender und Ziel) und `tokens.kim` (Absender-IDs der Nachrichten ohne Ziel, je Absender höchstens eine) | gemSpec_CM_KOMLE, gemSpec_FD_KOMLE (plausibel) |
| **Zugewiesenes E-Rezept** | Eine Software des Auslösers hat eine KIM-Nachricht mit einer E-Rezept-Zuweisung abgeholt und das Rezept noch nicht eingelöst. Stand in der Topologie: `tokens.mails` mit `rezept` und `fetched` | gemILF_PS_eRp (Kap. 5.2.2.1, 5.3.14) (plausibel) |
| **Gerät vorhanden** | Ein Gerät des Typs existiert in der Topologie und ist nicht ausgefallen. Braucht der Ablauf eine Verbindung zu ihm, muss auch sie bestehen (Auslegung #500; betrifft Aktionen mit KIM-Clientmodul, CardLink, Krankenkasse und Primärsystem am mobilen KT) | Arch |
| **ZETA-Token** | Ein Access Token wurde am `simDate` ausgestellt. Er gilt bis Tagesende von `simDate` und ist nach dem Tageswechsel nicht mehr erfüllt. Stand in der Topologie: `tokens.zeta` (Ausstellungstag) | gemSpec_ZETA, Info_VSDM2_ZETA_PoPP (Vereinfachung: gemSpec_VSDM_2 A_26746 nennt für VSDM 2.0 standardmäßig 5 Minuten, gemSpec_ZETA A_28527 keine feste Dauer) |
| **PoPP-Token** | Für eine eGK im Terminal des Zugangs oder im Auslöser wurde ein PoPP-Token ausgestellt (Vereinfachung: irgendeine dieser eGK genügt). Er gilt für den Behandlungsfall dieser eGK und hängt an ihrer `id`. Stand in der Topologie: `tokens.popp` (eGK-IDs), eine eGK ohne `id` trägt erst nach der Ausstellung einen Token (Auslegung TI-2.0-Aktionen, 6.2) | gemSpec_PoPP_Service, gemSpec_VSDM_2 (plausibel) |
| **Befugnis (ePA)** | Prüfungsnachweis oder PoPP-Token. Dauer: 90 Tage in Praxis und Krankenhaus, 3 Tage in der Apotheke | gemSpec_Aktensystem_ePAfueralle, gematik ePA für alle Praxen, gematik ePA für alle Apotheken (bestätigt, A_23941-01) |

Die erste nicht erfüllte Bedingung liefert die Begründung im
ausgegrauten Menüeintrag.

**Auslegung (2026-12-23, Issue #274, ersetzt #215):** Die ZETA-Anmeldung mit
der SMC-B braucht den Baustein Zugang. Der PoPP-Token braucht eine
freigeschaltete SMC-B oder ein HSM-B (gemSpec_PoPP_Service AF_10402). Den
Zugang braucht er nur, wenn die eGK in einem eHealth-Kartenterminal steckt.
Die VSDM-2.0-Prüfung läuft ohne Zugang über das Internet. Ihr PoPP-Token hängt
im Modell aber an der eGK, steckt diese in einem Kartenterminal, muss der Zugang
erreichbar sein (Vereinfachung). VSDM 1.0 mit dem Konnektor bleibt
unberührt. Status: plausibel (gemILF_PS, gemSpec_ZETA, gemSpec_PoPP_Service).

**Auslegung (2026-12-23, Issue #342):** Der PoPP-Token braucht zusätzlich den
ZETA-Token, weil sich die Einrichtung zuerst per ZETA anmeldet und dann mit dem
Access Token zum PoPP-Service verbindet (gemSpec_PoPP_Service Kap. 4.2, 4.3,
AF_10402). Auch das AVS bietet deshalb die ZETA-Anmeldung an. In Wirklichkeit hat
der PoPP-Service einen eigenen ZETA Guard, im Modell gilt ein ZETA-Token für alle
Dienste der TI 2.0 (Vereinfachung). Bei den Apps der Versicherten bleibt der
Austausch zwischen IDP-Dienst oder Aktensystem und dem sektoralen IDP im Text,
weil er kein eigener Schritt der App ist.

**Auslegung (2026-11-19, Token):** „Einmal am Tag“ wird zu „bis Tagesende
von `simDate`“ vereinfacht; der ZETA-Token ist nur erfüllt, wenn
`tokens.zeta` gleich `simDate` ist (auch ein zurückgestelltes Datum macht
ihn ungültig). Es gibt einen ZETA-Token je Topologie, nicht je Gerät. Die
interne Ausstellung (DPoP, Client-Attestation) ist nicht modelliert. Beide
Token erscheinen nur als Bedingung im ausgegrauten Menüeintrag, nicht am
Gerät. Der Zustand steht in der Datei; Altdateien ohne `tokens` laden ohne
Token. Status: Vereinfachung.

**Auslegung (2026-11-10):** (a) „Gerät vorhanden“ ist bewusst nur
ein Existenztest, Status `Vereinfachung` (Quellen nennen keine feste
Verkabelung des KIM-Clientmoduls). (b) K-7 steht im Katalog als
`{card: egk, pin: true}`, die Engine liest `pinActive` über `cardState`.
(c) PC und Tablet erben die Aktionen der Software (PVS, KIS, AVS), die
auf ihnen oder auf einem erreichbaren Server läuft, ohne einen Weg über ein anderes
Primärsystem. (d) Karten dürfen auf mehrere Terminals desselben Zugangs verteilt sein
(Baustein „Karte X“); gilt das zugeordnete Terminal (P-29), zählt nur
dieses. Steckt eine benötigte Karte in mehr als einem Terminal ohne
Zuordnung, ist die Aktion aktiv mit Liste `chooseTerminal`. Bei mehreren
Zugängen gilt die Aktion, wenn sie an einem von ihnen erfüllt ist.
(e) Bei Alternativen („oder“) im Menüeintrag nennt die Begründung alle
Alternativen, damit klar ist, was fehlt. Bekannte Grenze bei mehreren
Zugängen: der Weg zum Dienst ist nicht an den Zugang der Karte gebunden
(Issue #60).

**Auslegung (2026-12-26, #508):** Bei CardLink liest die versicherte Person
ihre eGK am eigenen Smartphone ein (gemSpec_eHealth-CardLink Kap. 2.1). Eine
eGK in einem Kartenterminal der Apotheke erfüllt „eGK per NFC“ deshalb nicht.
Ohne eGK am CardLink lautet der Grund „Keine eGK am CardLink.“

**Auslegung (2026-12-26, #496):** Eine Aktion ist gesperrt, solange ein
Gerät fehlt oder ausgefallen ist, das ihr Ablauf braucht. „Gerät vorhanden“
verlangt deshalb ein Gerät ohne Störung.

**Auslegung (2027-01-01, #652, ändert #496):** Ein simulierter Ausfall (Gerät
ausgefallen, Verbindung getrennt) sperrt nicht, wenn die Aktion ohne ihn
möglich wäre und ihr Ablauf das ausgefallene Element berührt. Sie läuft bis zum
ersten Schritt, den der Ausfall trifft, und bleibt dort stehen. Fehlendes und
nicht Verbundenes sperrt weiter, ebenso ein ausgefallener Auslöser. Trifft der
Ausfall nur eine Voraussetzung abseits des Ablaufs, bleibt die Aktion mit Grund
gesperrt.

**Auslegung (2026-12-26, #500, ersetzt (a)):** Eine Aktion ist auch gesperrt,
solange ein Schritt ihres Ablaufs keinen Weg hat. Bei „Gerät vorhanden“
entscheidet das der Ablauf (Abschnitt 7), weil die Quellen keine feste
Verkabelung nennen. Der Sperrgrund nennt die beiden Geräte ohne Weg.
Das mobile Kartenterminal ist ausgenommen: „Daten ans Primärsystem
übergeben“ verlangt nur ein vorhandenes Primärsystem.

\* Im Modus Einfach gilt das KIM-Clientmodul als Teil des Primärsystems,
der sektorale IDP als Teil der Versicherten-App (Vereinfachung).

### 6.2 PVS, KIS (und deren PC/Tablet als Arbeitsplatz)

| Aktion | Voraussetzungen | Ablauf | Quelle |
|---|---|---|---|
| eRezept ausstellen | Zugang, TI, HBA (QES), SMC-B, IDP, E-Rezept | `erezept` | gemILF_PS_eRp, gemSpec_FD_eRp, KH (HBA für QES) |
| E-Rezept direkt zuweisen (Zytostatika) | wie eRezept ausstellen, dazu KIM-Clientmodul\*, KIM, VZD. Ziel: AVS | `erezeptZuweisen` | gemILF_PS_eRp (Kap. 5.2.2.1, A_21400, A_21723, A_21870) |
| eAU ausstellen und per KIM senden | Zugang, TI, HBA (QES), SMC-B, KIM-Clientmodul\*, KIM, VZD, Krankenkasse | `eau` | PM eAU, gemSpec_CM_KOMLE |
| eArztbrief per KIM senden | Zugang, TI, HBA (QES), SMC-B, KIM-Clientmodul\*, KIM, VZD. Ziel: PVS, KIS, Pflege-Software. Legt die Nachricht ab | `kim` | gemSpec_CM_KOMLE, KIM-DK |
| KIM-Nachricht senden | Zugang, TI, SMC-B oder HSM-B, KIM-Clientmodul\*, KIM, VZD. Ziel: PVS, KIS, Pflege-Software, AVS. Legt die Nachricht ab (6.1 „KIM-Nachricht“) | `kim` | gemSpec_CM_KOMLE, gemF_TI-Gateway |
| KIM-Nachricht abholen | wie Senden, aber ohne VZD, dazu KIM-Nachricht eines anderen Absenders. Löscht sie auf dem Fachdienst | `kimAbholen` | gemSpec_CM_KOMLE, gemSpec_FD_KOMLE |
| eAU-Kopie in die ePA hochladen | Zugang, TI, SMC-B, Befugnis, IDP, ePA | `epa` | gemILF_PS_ePA (Kap. 6.1.6), KBV (nur auf Wunsch) |
| Befund in die ePA hochladen | Zugang, TI, SMC-B, Befugnis, IDP, ePA | `epa` | gemILF_PS_ePA |
| Dokumente in der ePA einsehen | Zugang, TI, SMC-B, Befugnis, IDP, ePA. Nennt das Haus, das zuletzt einen Befund hochgeladen hat | `epa` | gemILF_PS_ePA (Kap. 3.9, 3.11.4) |
| ePA-Medikationsliste einsehen | Zugang, TI, SMC-B, Befugnis, IDP, ePA | `epa` | gemSpec_Aktensystem_ePAfueralle, gemILF_PS_ePA |
| Notfalldatensatz schreiben | Zugang, eGK, HBA (QES) | `notfalldatenSchreiben` | gemSpec_FM_NFDM (NFDM-A_2113, NFDM-A_2115), gemILF_PS_NFDM (NFDM-A_2298), KH |
| Persönliche Erklärungen schreiben | Zugang, eGK, SMC-B oder HBA | `notfalldaten` | gemILF_PS_NFDM (Kap. 5.2.6), KH (Schreiben mit SMC-B) |
| Notfalldaten lesen | Zugang, eGK, HBA oder SMC-B (freigeschaltet) | `notfalldaten` | gemSpec_FM_NFDM (NFDM-A_2110, NFDM-A_2112), KH |
| Medikationsplan erstellen/aktualisieren | Zugang, eGK (mit PIN, K-7), HBA oder SMC-B (freigeschaltet) | `emp` | gemILF_PS_AMTS, gemSysL_AMTS_A, gemILF_PS_AMTS_V1.7.0 (Kap. 4.2.1, 5.4) |
| Medikationsplan auslesen | Zugang, eGK (mit PIN, K-7), HBA oder SMC-B (freigeschaltet) | `emp` | gemSysL_AMTS_A, gemILF_PS_AMTS_V1.7.0 (Kap. 4.2.1, 5.4) |
| VSDM-Prüfung anstoßen | Zugang, TI, eGK, SMC-B oder HBA, VSDM | `vsdm` | gemSysL_VSDM, gemILF_PS |
| ZETA-Anmeldung (SMC-B) | Zugang, SMC-B (freigeschaltet), ZETA Guard erreichbar. Stellt den ZETA-Token aus | `zeta` | gemSpec_ZETA (Kap. 5.12.2.5, A_25645-01) |
| PoPP-Token beantragen (eGK) | eGK (auch im Standardkartenleser am Rechner, K-13), SMC-B (freigeschaltet) oder HSM-B, ZETA-Token, PoPP-Service erreichbar. Stellt den PoPP-Token für die eGK aus | `popp` | gemSpec_PoPP_Service (Kap. 4.2, 4.3, AF_10402), gemILF_PS, Info_VSDM2_ZETA_PoPP (plausibel) |
| VSDM-2.0-Prüfung | ZETA-Token, PoPP-Token, VSDM 2.0 erreichbar | `vsdm2` | gemSpec_VSDM_2, gemSpec_ZETA, Info_VSDM2_ZETA_PoPP (plausibel) |
| ZETA-Anmeldung (HSM-B) | HSM-B, ZETA Guard erreichbar. Stellt den ZETA-Token aus | `zetaHsmb` | gemF_TI-Gateway, gemSpec_ZETA (Kap. 5.12.2.5), gemSpec_PoPP_Service (AF_10402) |
| ePA-Zugriff über TI-Gateway (PoPP) | HSM-B, Zugang, TI, PoPP-Token, IDP und ePA erreichbar | `epaGateway` | gemSpec_Aktensystem_ePAfueralle, gemILF_PS_ePA, gemF_TI-Gateway, Info_VSDM2_ZETA_PoPP (plausibel) |

**Auslegung (2026-11-26, Issue #254):** Mobiler Zugriff einer Hebamme. Das
Dienst-Smartphone bietet die Aktionen der PS-App an. Reihenfolge:
ZETA-Anmeldung (HSM-B), PoPP-Token beantragen, ePA-Zugriff über das
TI-Gateway, jede gesperrt, solange ihre Voraussetzung fehlt. Die
VSDM-2.0-Prüfung gehört nicht dazu: gemSpec_VSDM_2 (A_26743) lässt die
Geburtshilfe nicht zu (Auslegung 2026-12-24, Issue #360). Die SMC-B-Aktion
`zeta-anmelden` bleibt, beide melden sich ohne IDP direkt am ZETA Guard an (Issue #323).
Das HSM-B ist eine Karte (Kartenart `hsmb`, K-10) im TI-Gateway, einer
Software zugeordnet. Es ersetzt die SMC-B bei der ZETA-Anmeldung und beim ePA-Zugriff
über das TI-Gateway; alle anderen Aktionen, auch die klassischen ePA-Aktionen
und `vsdm-pruefen`, brauchen weiter SMC-B oder HBA (offen, ob das HSM-B dort
ebenfalls gelten soll). Gründe in dieser
Reihenfolge: abgelaufen, kein HSM-B gesteckt, keiner Software dieses Geräts
zugeordnet, Gateway nicht erreichbar. Löscht man die Software, entfernt das Löschen die Zuordnung an allen HSM-B
(das HSM-B bleibt stecken, ohne Software). Eine `software`-Angabe, die in einer
Datei auf keinen Knoten zeigt, ist nur an diesem Sperrgrund sichtbar (kein
eigener Check). Alte Zwischenstände mit `config.hsmb` am Gateway verlieren das
Feld ohne Migration (das Schema ignoriert unbekannte Felder).
Die ePA erreicht das Smartphone über das TI-Gateway (TI 1.0), der Zugriff läuft
mit dem PoPP-Token, ohne ZETA Guard (Rückmeldung des Prüfers).
Das PoPP-Token holt das PS wie bisher direkt beim PoPP-Service über das
Internet. Der HBA ist nicht nötig. Status: plausibel.

**Auslegung (2026-11-19, TI-2.0-Aktionen):** (a) Die Token werden am Ende
des Ablaufs ausgestellt, nicht beim Start, und nur, wenn kein Schritt ein
Problem hat; ein abgebrochener Ablauf stellt nichts aus. Die Ausstellung
ist ein Schritt für Rückgängig. (b) `vsdm` (VPN, VSDM 1.0) bleibt
unverändert und steht neben VSDM 2.0; beide sind einzeln wählbar (X-1
bleibt). (c) Eine eGK ohne `id` bekommt bei der PoPP-Ausstellung eine freie
`id`, damit der Token an ihr hängen kann. (d) Karten im eHealth-Kartenterminal nutzen die Aktionen über den Zugang
(Auslegung 2026-12-23, Issue #274, siehe 6.0 und 6.1). P-30 und P-4 gelten.
(e) Der Schritt ZETA Guard→VSDM 2.0 im Ablauf `vsdm2` folgt der direkten
Verbindung (Regelwerk 4.2), weil die Pfadregel nur Wege vom Auslöser kennt.
Status: plausibel.

**Aktionen starten am Rechner:** PC, Tablet und Server bieten die
Aktionen der Software an, die auf ihnen läuft; ein Arbeitsplatz (PC, Tablet)
auch die der Software auf einem erreichbaren Server (z. B. KIS). Die Software
ist im Ablauf der Absender (Rolle `P`): Das Paket läuft von ihr über den
Rechner und die Netzgeräte zum Zugang. Software mit Rechner bietet in keinem
Modus selbst Aktionen an, Software ohne Rechner startet selbst. Quelle:
gemILF_PS (Arbeitsplatz im Infomodell).

**Arbeitsplatz-PC und Visite-Tablet** bieten die Aktionen der Software
an, an der sie arbeiten (Arbeitsplatz im Infomodell,
gemILF_PS). **RIS und LIS** bieten nur „Befund in die ePA hochladen“
und „eArztbrief per KIM senden“ mit denselben Voraussetzungen (plausibel,
KH).

### 6.3 AVS (Apotheke)

| Aktion | Voraussetzungen | Ablauf | Quelle |
|---|---|---|---|
| eRezept einlösen (eGK einlesen) | Zugang, TI, SMC-B, eGK, Prüfungsnachweis, IDP, E-Rezept | `erezeptEinloesen` | gemF_eRp_Autorisierung_Apo, FP eHealth-CardLink, gemILF_PS_eRp (Kap. 5.3.1) |
| eRezept einlösen (Rezeptcode scannen) | Zugang, TI, SMC-B, IDP, E-Rezept | `erezeptEinloesenCode` | FP E-Rezept Apotheken, gemILF_PS_eRp (Kap. 5.3.3) |
| Zugewiesenes E-Rezept einlösen | Zugang, TI, SMC-B, IDP, E-Rezept, zugewiesenes E-Rezept (6.1) | `erezeptEinloesenZugewiesen` | gemILF_PS_eRp (Kap. 5.3.14, 5.4.1) |
| KIM-Nachricht abholen | wie in 6.2 | `kimAbholen` | gemSpec_CM_KOMLE, gemILF_PS_eRp (Kap. 5.3.14) |
| eRezept per CardLink einlösen (Fernversorgung) | Zugang, TI, CardLink am Zugang, eGK per NFC, SMC-B, Prüfungsnachweis, E-Rezept | `cardlinkErp` | FP eHealth-CardLink, gemSpec_eHealth-CardLink |
| E-Rezept einlösen (PoPP-Token) | Zugang, TI, SMC-B, PoPP-Token, IDP, E-Rezept | `erezeptEinloesenPopp` | gemILF_PS_eRp (A_22434-02, A_22437-02) |
| Quittung zum E-Rezept abrufen | Zugang, TI, SMC-B, IDP, E-Rezept | `erezeptQuittung` | gemILF_PS_eRp (A_19287-02) |
| E-Rezept zurückgeben | Zugang, TI, SMC-B, IDP, E-Rezept | `erezeptZurueckgeben` | gemILF_PS_eRp (A_19249) |
| ZETA-Anmeldung (SMC-B oder HSM-B) | wie in 6.2 | `zeta`, `zetaHsmb` | gemSpec_ZETA (Kap. 5.12.2.5), gemSpec_PoPP_Service (AF_10402) |
| PoPP-Token beantragen (eGK) | wie in 6.2 | `popp` | gemSpec_PoPP_Service (plausibel) |
| Medikationsplan aktualisieren | Zugang, eGK (mit PIN, K-7), SMC-B (freigeschaltet) | `emp` | gemILF_PS_AMTS (Kap. 4.1), gemILF_PS_AMTS_V1.7.0 (Kap. 4.2.1, 5.4) |
| Medikationsplan auslesen | Zugang, eGK (mit PIN, K-7), SMC-B (freigeschaltet) | `emp` | gemSysL_AMTS_A, gemILF_PS_AMTS_V1.7.0 (Kap. 4.2.1, 5.4) |
| ePA-Medikationsliste einsehen | Zugang, TI, SMC-B, Befugnis (3 Tage), IDP, ePA | `epa` | gemSpec_Aktensystem_ePAfueralle, gematik ePA für alle Apotheken, gemILF_PS_ePA |

Auslegung (2026-12-23, Issue #282): Damit die Apotheke mit dem PoPP-Token
einlösen kann, beantragt auch das AVS den Token. Quittung und Rückgabe setzen in
Wirklichkeit ein abgerufenes Rezept voraus, das Modell merkt sich das nicht
(Abschnitt 7, „Kein fachlicher Zustand“).

### 6.4 Pflege-Software

| Aktion | Voraussetzungen | Ablauf | Quelle |
|---|---|---|---|
| Dokument in die ePA hochladen / einsehen | Zugang, TI, SMC-B, Befugnis, IDP, ePA | `epa` | gematik Pflege-FAQ, gemSpec_Aktensystem_ePAfueralle, gemILF_PS_ePA |
| KIM-Nachricht senden | Zugang, TI, SMC-B oder HSM-B, KIM-Clientmodul\*, KIM, VZD | `kim` | gematik Pflege-FAQ, gemSpec_CM_KOMLE |
| KIM-Nachricht abholen | wie Senden, aber ohne VZD, dazu KIM-Nachricht eines anderen Absenders | `kimAbholen` | gemSpec_CM_KOMLE, gemSpec_FD_KOMLE |
| ZETA-Anmeldung (HSM-B) | wie in 6.2 | `zetaHsmb` | gemSpec_ZETA (Kap. 5.12.2.5), gemSpec_PoPP_Service (AF_10402) |
| PoPP-Token beantragen (eGK) | wie in 6.2 | `popp` | gemSpec_PoPP_Service (plausibel) |
| ePA-Zugriff über TI-Gateway (PoPP) | wie in 6.2 | `epaGateway` | gemSpec_Aktensystem_ePAfueralle (A_23941-01), gemILF_PS_ePA (plausibel) |

Auslegung (2026-12-24, Issue #362): Der ambulante Pflegedienst greift beim
Hausbesuch mit HSM-B und PoPP-Token auf die ePA zu. Den Token bekommt jede
Einrichtung mit SM(C)-B (gemPolicy_ZETA_PoPP Kap. 2.1.1), die Befugnis der Pflege
gilt 90 Tage. Eine VSDM-2.0-Prüfung bietet die Pflege-Software nicht an, weil
gemSpec_VSDM_2 (A_26743) die Pflege nicht zulässt. Status: plausibel.

### 6.5 Kartenterminals, CardLink und TI-Messenger-Client

| Gerät | Aktion | Voraussetzungen | Ablauf | Quelle |
|---|---|---|---|---|
| eHealth-KT, mobiles KT | Karte stecken / ziehen | K-1, K-2 | Dialog | gemSpec_KT |
| TI-Gateway | HSM-B stecken / ziehen | K-2, K-10 | Dialog | gemF_TI-Gateway |
| Mobiles KT | eGK offline einlesen | eGK, dazu HBA oder SMC-B im mobilen KT | `mobkt` | gemSpec_MobKT (bestätigt, Kap. 2.1.1 und 2.1.2) |
| Mobiles KT | Daten ans Primärsystem übergeben | USB-Verbindung zum Primärsystem | `mobkt` | gemSpec_MobKT |
| CardLink | eGK per Smartphone prüfen (VSDM) | eGK per NFC, CardLink am Zugang, SMC-B, VSDM | `cardlinkVsdm` | gemSpec_eHealth-CardLink |
| TI-Messenger-Client | TIM-Nachricht senden | TI-Messenger-FD erreichbar (direkt oder über das Internet). Die Organisation gilt als per SMC-B registriert (Vereinfachung). Ziel: TI-Messenger-Client | `tim`, mit Ziel `timZiel` | gemSpec_TI-M_Basis, FP TI-Messenger |

Auslegung (2026-11-21, Issue #219): Das eHealth-KT löst keine Aktion selbst
aus. Aufrufe kommen vom Arbeitsplatz (gemILF_PS, Aufrufkontext). Am KT bleibt
nur Karte stecken / ziehen. Mobiles KT und CardLink sind nicht betroffen.

### 6.6 Versicherte

| Aktion | Voraussetzungen | Ablauf | Quelle |
|---|---|---|---|
| E-Rezept-App: Rezepte mit GesundheitsID abrufen | E-Rezept-FD und IDP erreichbar (direkt oder über das Internet), GesundheitsID (sektoraler IDP\*) | `appErezept` | gemSpec_eRp_FdV (Kap. 3.2), gemSpec_IDP_Dienst (Kap. 2.1, 3.8.1), gemSpec_IDP_Sek |
| E-Rezept-App: Rezepte mit eGK und PIN abrufen | E-Rezept-FD und IDP erreichbar (direkt oder über das Internet), eGK per NFC. Auslegung (2026-12-23, Issue #275): eigene Aktion, weil die Anmeldung einen anderen IDP nutzt | `appErezeptEgk` | gemSpec_eRp_FdV (Kap. 5.1.3.1) |
| ePA-App: Akte ansehen, Befugnis verwalten | ePA erreichbar (direkt oder über das Internet), GesundheitsID (sektoraler IDP\*) | `appEpa` | gemSpec_Aktensystem_ePAfueralle (Kap. 3.16.1, A_25717-03), gemSpec_IDP_Sek |

### 6.7 Alle Geräte und Verbindungen

- Details anzeigen (FR-11)
- Gerät: Ausfall simulieren / wieder in Betrieb nehmen (FR-18, P-1)
- Verbindung: trennen / wiederherstellen (FR-18, P-2)
- Einstellungen öffnen (FR-17)

## 7. Abläufe

Rollen: P = Primärsystem, CM = KIM-Clientmodul, K = Zugang
(Konnektor/TI-Gateway), T = Kartenterminal, V = VPN-Zugangsdienst.
Im Katalog stehen `P` (Auslöser), `K`, `T` und sonst Gerätetyp-IDs
(`CM` ist `kimcm`, `V` ist `vpn`); `E` ist eine Seite außerhalb der
Topologie (Empfänger von `tim`, Smartphone der versicherten Person bei
CardLink). Auslegung 2026-11-10: Bei `mobkt` ist `P` das per USB
verbundene Primärsystem. Ohne Weg nach 6.0 hat ein Schritt keine Knoten.
„über K→V“ heißt: Das Primärsystem spricht selbst mit dem Dienst, der
Zugang leitet die Pakete nur durch den VPN-Tunnel weiter. Die Texte je
Schritt stehen in `flows.json`: Titel und Erklärung sind allgemein
verständlich, Protokolle und Wege stehen im Feld `tech`.

| Ablauf | Schritte (Protokoll) | Status | Quelle |
|---|---|---|---|
| `erezept` | P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Access Token · P→E-Rezept-FD Rezept anlegen (VAU, FHIR, über K→V) · E-Rezept-FD→P Rezept-ID · P→K Signaturauftrag (SOAP) · K→T HBA signiert, QES (SICCT, ISO 7816) · K→P signierte Verordnung · P→E-Rezept-FD Rezept aktivieren · E-Rezept-FD→ePA Verordnungsdaten an die Medikationsliste (innerhalb der TI, entfällt ohne erreichbare ePA) | Vereinfachung | gemILF_PS_eRp (A_19274-01, A_19276, A_19273-01), gemSpec_FD_eRp (A_28691), gemSpec_KT, gemSpec_Aktensystem_ePAfueralle (A_24145) |
| `vsdm` | P→K ReadVSD (SOAP) · K→T eGK lesen (SICCT) · T→K Kartendaten · K→V→VSDM Abgleich, Prüfziffer · K→P Daten und Prüfungsnachweis | bestätigt | gemSysL_VSDM, gemILF_PS, gemSpec_FM_VSDM |
| `zeta` | P→K Signatur mit der SMC-B anfordern · K→T SMC-B ansprechen · T→K Signatur der SMC-B · K→P Signatur zurück · P→ZETA Guard signiertes Token vorlegen (Token Exchange, über das Internet) · ZETA Guard→P Access Token | Vereinfachung | gemSpec_ZETA (Kap. 3.3, 5.12.2.5, A_25645-01, A_25662), gemSpec_KT (A_22456) |
| `popp` | P→PoPP-Service Verbindung mit dem Access Token der ZETA-Anmeldung (über das Internet) · T→P eGK-Daten (je nach Auslöser: Kartenterminal über den Zugang K, am Dienst-Smartphone liest die PS-App die eGK per NFC und reicht die Kartenkommunikation an den PoPP-Service durch, mit Standardkartenleser am Rechner ebenso) · PoPP-Service→P PoPP-Token | plausibel | gemSpec_PoPP_Service (Kap. 4.2, 4.3), gemILF_PS, Info_VSDM2_ZETA_PoPP |
| `zetaHsmb` | P→K Signatur mit dem HSM-B anfordern (über das Internet, durch den VPN-Tunnel zum TI-Gateway) · K→P Signatur · P→ZETA Guard signiertes Token vorlegen (Token Exchange, über das Internet) · ZETA Guard→P Access Token | Vereinfachung | gemF_TI-Gateway (A_23353-01, Kap. 6.3.2), gemSpec_ZETA (Kap. 5.12.2.5, A_25645-01, A_25662), gemSpec_PoPP_Service (AF_10402) |
| `epaGateway` | P→K Authentisierung mit dem HSM-B (über das Internet) · P→IDP Anmeldung (über Internet und TI-Gateway) · IDP→P Token · P→ePA PoPP-Token als Befugnis einstellen · P→ePA Zugriff (über das Internet zum TI-Gateway, dann durch den VPN-Tunnel seines Zugangsmoduls zur ePA) · ePA→P Akteninhalt | plausibel | gemSpec_Aktensystem_ePAfueralle, gemILF_PS_ePA (Kap. 3.9, 6.1.1, A_27631), gemF_TI-Gateway, Info_VSDM2_ZETA_PoPP |
| `vsdm2` | P→ZETA Guard Zugriff mit Access Token und PoPP-Token (über das Internet) · ZETA Guard→VSDM 2.0 Abfrage · VSDM 2.0→P Versichertenstammdaten und Prüfziffer | plausibel | gemSpec_VSDM_2, gemSpec_ZETA, Info_VSDM2_ZETA_PoPP |
| `notfalldaten` | P→K Fachmodul NFDM (SOAP) · K→T C2C-Authentisierung HBA/SMC-B mit eGK, eGK-PIN je nach Fall · K→T Schreib-/Leseauftrag (SICCT) · T→K eGK bestätigt · K→P, **ohne VPN und ohne Fachdienst** | bestätigt | gemSpec_FM_NFDM (Kap. 6.1.1.2.1, NFDM-A_2112), gemILF_PS_NFDM (Kap. 4.2.1, 5.2.6) |
| `notfalldatenSchreiben` | P→K Signaturauftrag (SOAP) · K→T QES mit dem HBA · K→P signierter Notfalldatensatz · P→K Fachmodul NFDM (WriteNFD) · K→T C2C-Authentisierung HBA/SMC-B mit eGK, eGK-PIN falls aktiviert · K→T schreiben (SICCT) · T→K eGK bestätigt · K→P, **ohne VPN und ohne Fachdienst** | bestätigt | gemSpec_FM_NFDM (Kap. 6.1.1.2.2, NFDM-A_2113, NFDM-A_2115), gemILF_PS_NFDM (Kap. 4.2.1, 5.1.5, NFDM-A_2298) |
| `emp` | P→K Fachmodul AMTS (ReadMP/WriteMP) · K→T C2C-Authentisierung HBA/SMC-B mit eGK, eGK-PIN · T→K · K→P, **ohne VPN und ohne Fachdienst** | bestätigt | gemSysL_AMTS_A, gemILF_PS_AMTS, gemILF_PS_AMTS_V1.7.0, gemSpec_Kon |
| `eau` | P→K Signaturauftrag · K→T QES mit dem HBA · K→P signierte eAU · P→VZD KIM-Adresse der Krankenkasse (über K→V) · P→CM eAU (SMTP) · CM→K Nachricht mit der SMC-B signieren und mit den Zertifikaten von Empfänger und Absender verschlüsseln · CM→KIM (mTLS, über K→V) · KIM→Krankenkasse · Zustellbestätigung (DSN) des empfangenden KIM-Servers · KIM→CM→P Zustellbestätigung | bestätigt | gemSpec_CM_KOMLE, KBV Technische Anlage eAU (P5-02, P5-04), PM eAU, KIM-DK, gemSpec_Kon, gemSpec_FD_KOMLE |
| `kim` | P→K QES mit dem HBA, nur beim eArztbrief · P→CM Nachricht (SMTP) · CM→VZD Empfänger · CM→K signieren mit der SMC-B (bei der KIM-Nachricht auch mit dem HSM-B) und verschlüsseln wie bei `eau` · CM→KIM durch den VPN-Tunnel des Zugangs (beim TI-Gateway das integrierte Zugangsmodul) | plausibel | gemSpec_CM_KOMLE, gemSpec_VZD_FHIR_Directory, gemSpec_Kon |
| `kimAbholen` | P→CM Abruf (POP3) · KIM→CM Nachricht durch den VPN-Tunnel, der Fachdienst löscht sie (Vereinfachung, belegt ist nur das Löschen nach Fristablauf: gemSpec_FD_KOMLE Kap. 3.8) · CM→K Entschlüsseln mit SMC-B oder HSM-B · CM→P Übergabe | plausibel | gemSpec_CM_KOMLE, gemSpec_FD_KOMLE |
| `epa` | P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Token · Befugnis prüfen (Prüfungsnachweis oder PoPP) · P→ePA Dokument bzw. Abfrage (VAU, FHIR, über K→V) · ePA→P | Vereinfachung | gemILF_PS_ePA, gemSpec_Aktensystem_ePAfueralle |
| `tim` | Client→TI-Messenger-FD (Matrix, Internet) · FD→FD des Empfängers (Föderationsliste, regelmäßig vom VZD bezogen: AF_10064-02, A_25637-01) · Zustellung | plausibel | gemSpec_TI-M_Basis |
| `timZiel` | Client→TI-Messenger-FD · FD prüft den Empfänger (Föderationsliste) · FD→Client des Ziels, sofort und ohne Abholen | Vereinfachung | gemSpec_TI-M_Basis |
| `erezeptEinloesen` | eGK-Weg: P→K ReadVSD mit eGK · K→V→VSDM Prüfungsnachweis · P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Access Token · P→E-Rezept-FD Abruf mit Prüfungsnachweis (über K→V) · E-Rezept-FD→P Verordnung | Vereinfachung | gemF_eRp_Autorisierung_Apo, FP eHealth-CardLink, gemILF_PS_eRp (Kap. 5.1.4) |
| `erezeptEinloesenCode` | Rezeptcode-Weg: wie `erezeptEinloesen` ohne eGK und ohne VSDM, also ab P→K Authentisierung mit der SMC-B | Vereinfachung | FP E-Rezept Apotheken, gemILF_PS_eRp (Kap. 5.1.4) |
| `erezeptZuweisen` | Anmeldung wie bei `erezept` · P→E-Rezept-FD Rezept anlegen (Workflow 169 oder 209), Rezept-ID und Zugriffscode · K→T QES mit dem HBA · P→E-Rezept-FD aktivieren · P→CM KIM-Nachricht mit Rezept-ID und Zugriffscode (Dienstkennung `eRezept;Zuweisung;V1.0`) · CM→VZD Apotheke · CM→K signieren und verschlüsseln · CM→KIM | Vereinfachung | gemILF_PS_eRp (Kap. 5.2.2.1, A_21723, A_21870), gemSpec_CM_KOMLE |
| `erezeptEinloesenZugewiesen` | wie `erezeptEinloesenCode`, der Zugriffscode kommt aus der KIM-Nachricht | Vereinfachung | gemILF_PS_eRp (Kap. 5.3.3, 5.3.14) |
| `erezeptEinloesenPopp` | P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Access Token · P→E-Rezept-FD Abruf mit PoPP-Token (über K→V) · E-Rezept-FD→P Verordnung | Vereinfachung | gemILF_PS_eRp (A_22434-02, A_22437-02) |
| `erezeptQuittung` | P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Access Token · P→E-Rezept-FD Quittung anfordern (über K→V) · E-Rezept-FD→P Quittung | Vereinfachung | gemILF_PS_eRp (A_19287-02) |
| `erezeptZurueckgeben` | P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Access Token · P→E-Rezept-FD Rezept zurückgeben (über K→V) · E-Rezept-FD→P Bestätigung | Vereinfachung | gemILF_PS_eRp (A_19249) |
| `cardlinkErp` | eGK→Smartphone (NFC, CAN) · Smartphone→CardLink (Internet) · CardLink→K wie ein Kartenterminal · P→K ReadVSD · K→V→VSDM Prüfungsnachweis · P→K Authentisierung mit der SMC-B · P→IDP Signatur vorlegen (über K→V) · IDP→P Access Token · P→E-Rezept-FD Abruf (über K→V) · E-Rezept-FD→P | bestätigt | FP eHealth-CardLink, gemSpec_eHealth-CardLink, gemILF_PS_eRp (A_23449-02) |
| `cardlinkVsdm` | wie `cardlinkErp` bis zum Prüfungsnachweis | bestätigt | gemSpec_eHealth-CardLink |
| `mobkt` | HBA oder SMC-B schaltet die eGK im mobilen KT frei (Card-to-Card) · eGK→Mobiles KT (offline lesen, speichern) · später Mobiles KT→P per USB (CT-API) | bestätigt | gemSpec_MobKT (Kap. 2.1.2) |
| `appErezept` | App→IDP Anmeldung starten · App→sektoraler IDP (GesundheitsID) · IDP→App Token · App→E-Rezept-FD (alles über das Internet) | bestätigt | gemSpec_eRp_FdV, gemSpec_IDP_Dienst (Kap. 3.8.1), gemSpec_IDP_Sek |
| `appErezeptEgk` | eGK mit CAN und PIN am Smartphone (NFC) · App→Internet→IDP · IDP→App Token · App→E-Rezept-FD | bestätigt | gemSpec_eRp_FdV |
| `appEpa` | App→ePA Anmeldung starten · App→sektoraler IDP (GesundheitsID) · App→ePA Zugriff (alles über das Internet) | bestätigt | gemSpec_Aktensystem_ePAfueralle (Kap. 3.16.1, A_25717-03), gemSpec_IDP_Sek |

Auslegung (2026-12-23, Issue #338, ersetzt #237 und #238): Einrichtungen melden
sich vor jedem Zugriff auf E-Rezept und ePA beim IDP an. Die SMC-B signiert, der
IDP stellt das Token aus (gemILF_PS_eRp Kap. 5.1.4, A_20665-02, A_20672, A_20673;
gemILF_PS_ePA Kap. 3.3.2). Das Primärsystem erreicht den IDP nur über seinen Zugang
(gemILF_PS_eRp Kap. 4.2, gemILF_PS_ePA Kap. 3.2), die E-Rezept-App über das Internet.
Vereinfacht: Das Token gilt nur für einen Vorgang, der VAU-Kanal hat keinen eigenen
Schritt. Alte Dateien mit dem IDP am Internet laden weiter, die Aktionen verlangen
dann die Verbindung zur TI.

Auslegung (2026-12-23, Issue #323): `zeta` und `zetaHsmb` melden sich ohne IDP
direkt am ZETA Guard an. Stationäre Clients tauschen dort das mit der SMC-B oder
dem HSM-B signierte Token gegen ein Access Token (gemSpec_ZETA Kap. 5.12.2.5), nur
mobile Clients nutzen einen IDP. Vereinfacht sind die Gültigkeit (in Wirklichkeit
Minuten, im Modell bis Tagesende) und die weggelassenen Teile Nonce, DPoP und
Attestierung.

Auslegung (2026-12-23, Issue #281): Der E-Rezept-Fachdienst übermittelt die
Verordnungsdaten an die Medikationsliste der ePA. Der Schritt steht am Ende von
`erezept` und läuft über das Gerät, an dem beide Dienste hängen (Zentrales Netz,
VPN-Zugangsdienst oder TI-Gateway, Vereinfachung). Fehlt die ePA oder ist sie
nicht erreichbar, entfällt er, das E-Rezept läuft wie bisher.

Auslegung (2026-12-23, Issue #275), KIM: Die QES mit dem HBA löst das
Primärsystem vor dem Versand über den Zugang aus, nicht das KIM-Clientmodul
(KBV, Technische Anlage eAU P4-01, P5-02). Für den eArztbrief ist das aus der
eAU abgeleitet, darum bleibt `kim` plausibel. Die SMC-B signiert die Nachricht,
verschlüsselt wird mit den Zertifikaten von Empfänger und Absender (KOM-LE-A_2299-03,
KOM-LE-A_2022-02).

Rollenbindung: Knoten werden über den Pfad nach 6.0 bestimmt, nicht
über „erstes passendes Gerät der Topologie“ wie im Mockup. Gibt es mehrere
Geräte eines Typs (z. B. KIM-Clientmodule), geht das mit direkter Kante zum
Primärsystem vor, sonst gilt der Pfad (Issue #256).

Auslegung (2026-12-27, Issue #518): Läuft eine Software auf mehreren Rechnern,
führt der Weg über den Rechner, der die Aktion auslöst. Hat er keinen eigenen
Netzweg, gibt es keinen Weg. Der Aufruf kommt vom Arbeitsplatz (gemILF_PS,
Aufrufkontext). Status: plausibel.

Auslegung (2026-12-24, Issue #370): Stecken die Karten eines Ablaufs in
verschiedenen Terminals, läuft jeder Schritt zu dem Terminal mit seiner Karte
(Feld `card` im Katalog). „Notfalldatensatz unterschreiben“ läuft also zum HBA,
„Auf die eGK schreiben“ zur eGK. Steckt die Karte in mehreren Terminals, wählt
der Nutzer (6.0).
gemSpec_Kon (V5.28.0) verlangt kein gemeinsames Terminal: Die eGK steckt lokal
am Arbeitsplatz, HBA und SMC-B dürfen in einem anderen Terminal des Mandanten
stecken (TIP1-A_4524-03, TIP1-A_4572). Card-to-Card spricht beide Terminals an,
gezeigt wird das mit der eGK. Status: Vereinfachung.

**Anzeige am Arbeitsplatz (Vereinfachung, Auslegung 2026-11-21, Issue #229):**
Läuft die Software eines Ablaufs auf einem Cloud-Server und wird er am
Arbeitsplatz ausgelöst, ist der letzte Schritt „Anzeige am Arbeitsplatz“:
die Software zeigt das Ergebnis über das Internet am lokalen PC an. Das
gilt nicht für die Token-Abläufe ZETA-Anmeldung und PoPP-Token, die nichts
anzeigen.

**Simulation und Bearbeitung:** Während eine Simulation läuft oder
pausiert, ist die Topologie gesperrt. Öffnen einer Datei, Moduswechsel,
Störungen und jede Änderung der Topologie brechen die Simulation ab.
Läuft ein Ablauf in einen Ausfall, endet die Simulation an diesem Schritt als
„Gestört“; die späteren Schritte bleiben offen (#652).

Auslegung (2026-11-29, Issue #260): Die Timeline im Player zeigt je Schritt
einen Knoten. Ein Klick darauf springt zu diesem Schritt: Läuft der Ablauf,
läuft er dort weiter, ist er pausiert, bleibt er pausiert, aus „Abgeschlossen“
wird er wie bei „Zurück“ pausiert. Ein abgebrochener Ablauf springt nicht.
Das Token entsteht weiter nur, wenn der Ablauf ohne Problem abgeschlossen ist.

Auslegung (2026-12-26, Issue #495): Beim Abspielen rückt der Plan nach, wenn
Geräte oder Leitungen des Schritts nicht frei zu sehen sind, und kehrt am Ende
zur Übersicht zurück. Wer selbst verschiebt oder zoomt, behält die Ansicht bis zur
„Übersicht“ oder zum nächsten Start. Das Paket läuft im
Plan auf kurzen und langen Leitungen etwa gleich schnell. Reicht die Zeit eines
Schritts dafür nicht, wartet der Player, bis das Paket angekommen ist.

**Kein fachlicher Zustand (Vereinfachung):** Das Modell merkt sich nicht,
ob ein Rezept ausgestellt oder ein Medikationsplan geschrieben wurde.
„eRezept einlösen“ funktioniert deshalb auch ohne vorheriges Ausstellen.
Das Tutorial führt die Schritte in der richtigen Reihenfolge: „Weiter“
und „Tutorial beenden“ sind gesperrt, solange die Aufgabe des Schritts
nicht erledigt ist; „Zurück“ bleibt frei. Auslegung (2026-11-15): Issue #160.
Ausnahmen sind die Token (6.1), die KIM-Nachricht (Issue #256), das zugewiesene
E-Rezept (Issue #635) und der letzte Befund in der ePA (Issue #634).

**Auslegung (2026-11-26, Issue #256), KIM senden und abholen:**

- Zwei Aktionen, verknüpft über `tokens.kim`: Senden legt die Nachricht der
  ersten Software des Auslösers ab, Abholen ist offen, wenn eine Nachricht eines
  anderen Absenders liegt, und löscht sie (POP3). Nachrichten mit Ziel regelt
  die Auslegung zum Austausch unten. Keine KIM-Adressen, je
  Absender höchstens eine Nachricht, ein gelöschter Absender zählt nicht.
  Status: Vereinfachung.
- KIM gilt mit SMC-B oder HSM-B (gemF_TI-Gateway); eAU und eArztbrief bleiben
  bei der SMC-B. Status: plausibel.
- Das KIM-Clientmodul bleibt eigenständig ohne `host` und spricht nicht selbst
  mit dem Internet: mobil läuft der Weg über das Dienst-Smartphone,
  stationär über PC, Switch und Router. Ab dem Internet führt immer ein VPN
  zum TI-Gateway (Regel 2c). Die Zuordnung zum Primärsystem läuft über die
  direkte Kante (4.2, A-6). Die Bevorzugung der direkten Kante gilt für alle
  Rollen. Status: Vereinfachung.

**Auslegung (2027-01-01, Issues #631 bis #635 und #639), Austausch zwischen Einrichtungen:**

- Aktionen mit Ziel fragen vor dem Start, an welches System im Plan es geht. Die
  Ziele klappen unter der Aktion in der Liste auf, zuletzt steht „Ohne Ziel“. Ein
  Klick auf ein Ziel startet. Steht kein passendes System im Plan, entfällt die
  Frage. Eigene Software ist kein Ziel. Passen mehrere Kartenterminals, stehen sie
  an derselben Stelle zur Wahl.
- KIM: Eine Nachricht mit Ziel holt nur dieses System ab, und zwar vor Nachrichten
  ohne Ziel. Eine Nachricht ohne Ziel kann jedes andere System abholen. Auch der
  eArztbrief liegt nach dem Senden auf dem Fachdienst. RIS und LIS senden, sind aber
  kein Ziel. Status: Vereinfachung.
- TI-Messenger: Beide Seiten nutzen denselben Fachdienst und sind schon in einem
  gemeinsamen Chatraum. In Wirklichkeit steht vor der ersten Nachricht eine
  Einladung (gemSpec_TI-M_Basis AF_10061-04, AF_10062-03). Status: Vereinfachung.
- ePA: Es gibt keinen Empfänger. Jede Einrichtung braucht eine eigene Befugnis nach
  dem Einlesen der eGK (gemILF_PS_ePA Kap. 3.9). Alle eGK im Plan gelten als dieselbe
  versicherte Person. Status: Vereinfachung.
- E-Rezept: Die Praxis darf nur im Sonderfall selbst zuweisen (Workflow 169 und 209,
  zum Beispiel anwendungsfertige Zytostatika; gemILF_PS_eRp Kap. 5.2.2.1). Ohne Ziel
  geht die Zuweisung an eine Apotheke außerhalb des Plans. Einlösen geht erst nach
  dem Abholen und nur einmal. Status: Vereinfachung.

## 8. Konfiguration

| Einstellung | Feld | Standard | Regel | Status | Quelle |
|---|---|---|---|---|---|
| Betriebsart | `mode` (KonnektorConfig) | Reihe | Reihe: Zugang zwischen LAN und Router, der Router führt ins Internet. Parallel: Zugang als Gerät im LAN, Router führt ins Internet. In beiden Fällen braucht der Zugang einen Weg ins Internet (P-33) | bestätigt | Betriebsarten, gemSpec_Kon (ANLW_ANBINDUNGS_MODUS) |
| SIS | `sis` (KonnektorConfig) | aus | Reihe: Internet über SIS möglich. Parallel: SIS optional (ANLW_INTERNET_MODUS) | bestätigt | gemSpec_Kon |
| VLAN | `vlan` | „TI“ | Geräte liegen im selben Segment wie der Zugang, sonst brauchen sie eine Route | Vereinfachung | DVO, gemSpec_Kon |
| Arbeitsplatz | `workplace` (Client, Terminal) | PC und Tablet: nächste freie ID (höchste vergebene AP-Nummer + 1). Kartenterminal: kleinster Arbeitsplatz ohne Terminal, sonst ungesetzt | jedem Arbeitsplatz ist im Normalfall ein Kartenterminal zugeordnet, mehrere dürfen sich eines teilen. Das Terminal wählt seine Arbeitsplätze aus der Liste, sein Name trägt die IDs | bestätigt | gemILF_PS, gemSpec_Kon |
| Pairing | `paired`, `pairedWith` (TerminalConfig) | ja, mit dem verbundenen Zugang | ohne Pairing führt der Konnektor nur eingeschränkte Kommandos aus | bestätigt | gemSpec_KT, gemSpec_Kon |
| Zertifikat gSMC-K | `certExpires` (KonnektorConfig) | 31.03.2029 | geprüft gegen `simDate` | bestätigt | Arch, gemF_Laufzeitverlängerung_gSMC-K |
| Zeitabweichung | `timeOffset` (KonnektorConfig) | 0 s | Grenzwert NTP_MAX_TIMEDIFFERENCE = 3600 s | bestätigt | gemSpec_Kon |
| Letzte Zeitsynchronisation | `lastTimeSync` (KonnektorConfig) | gleich `simDate` | Warnung nach 30 Tagen, kritisch nach 50 Tagen | bestätigt | gemSpec_Kon (NTP_WARN_PERIOD, NTP_GRACE_PERIOD) |
| Kritisches Update | `updateOk` (KonnektorConfig) | ja | fehlt es nach Frist, baut der Zugang keinen VPN-Tunnel mehr auf | bestätigt | Arch |
| TLS zum Primärsystem | `tlsClients` (KonnektorConfig) | ja | verschlüsselt die Verbindung zwischen Primärsystem und Zugang | bestätigt | gemILF_PS, gemSpec_Kon |
| IPsec an der Router-Firewall | `ipsecAllowed` (RouterConfig) | erlaubt | UDP 500/4500 und ESP für den VPN-Tunnel | bestätigt | gemSpec_VPN_ZugD |

Auslegung (2026-11-19, #213): Jeder Rechner mit Fähigkeit `workplace` (PC,
Tablet) hat seine eigene feste ID „AP-n“. Vergeben wird die höchste
vorhandene Nummer + 1, die ID ist nur lesbar. Der Name von PC und Tablet
trägt die ID („Typname AP-n“). Das Kartenterminal wählt
seinen Arbeitsplatz per Auswahlliste („keiner“ oder „AP-n – Rechnername“)
und übernimmt die ID in seinen Namen („Typname AP-n“; leer entfernt den
Namen). Die Auswahl überschreibt einen eigenen Namen. Ein neues Terminal
bekommt den kleinsten Arbeitsplatz ohne Terminal.
Server, KIM-Clientmodul, CardLink und mobiles KT haben keinen Arbeitsplatz.
Ein kopierter PC bekommt eine neue ID samt Namen, ein kopiertes Terminal
behält Arbeitsplatz und Namen. Ungesetzt heißt „keinem zugeordnet“. Keine
Migration alter Dateien.

Auslegung (2026-12-27, Issue #519, ergänzt #213): Einem Kartenterminal lassen
sich mehrere Arbeitsplätze zuordnen, die Auswahl erfolgt über Kontrollkästchen.
Der Name nennt bis zu drei IDs, darüber die erste und die Zahl der weiteren.
P-29, P-34 und die Wahl des Terminals (6.0) werten alle Zuordnungen aus.
gemSpec_Kon (Kap. 4.1.1.1, TAB_KON_509) lässt zu, dass Kartenterminals mehreren
Arbeitsplätzen lokal zugewiesen werden, gemILF_PS (Kap. 9.1.2, Tabelle 38)
nennt mehrere Arbeitsplätze an genau einem Kartenterminal. Die Trennung in
lokale und entfernte Kartenterminals bildet die App nicht ab. Status: bestätigt,
die fehlende Trennung ist eine Vereinfachung.

Das TI-Gateway nutzt die KonnektorConfig. Felder,
die für sie nicht gelten (`mode`, `sis`, `certExpires`), bleiben leer und erscheinen
nicht im Formular.

Auslegung (2027-01-01, Issue #645): Der Einbox-Konnektor im Rechenzentrum
(`konrz`, klassisches TI as a Service) verhält sich wie der Konnektor. Der Router der
Einrichtung verbindet sich per VPN mit seinem LAN (gemSpec_Kon TIP1-A_4724).
Betriebsart und SIS stellt die Einrichtung nicht ein. Seine gSMC-K läuft ab wie beim
Konnektor vor Ort. P-19 gilt wie beim TI-Gateway. Einbox-Konnektoren sind höchstens
bis Ende 2030 nutzbar (gematik, 2025-06-26). Status: plausibel.

Auslegung (2027-01-01, Issue #643): Das TI-Gateway steht beim Anbieter und schützt das
lokale Netz nicht (gemF_TI-Gateway Kap. 2). P-19 meldet deshalb jedes lokale Netz mit
Router ohne Firewall, unabhängig von `mode`. Ein mobiles Gerät ohne eigenen Router zählt
nicht.

Entschieden (2026-12-30, Issue #550): IP-Einstellungen gibt es nicht mehr. Entfallen
sind IP-Adresse, Netzmaske, Gateway, DNS, DHCP-Client, DHCP-Server und die Route in
die TI, dazu die Prüfregeln P-8 bis P-15, P-23, P-25 bis P-28 und P-35. Ihre Nummern
werden nicht neu vergeben. Ältere Dateien öffnen weiter, ein Hinweis nennt die Zahl
der Geräte, deren IP-Einstellungen entfallen.

Hostnamen der Dienste aus dem Mockup (`*.splitdns.ti-dienste.de` u. a.)
werden **nicht** übernommen: Split-DNS wird laut gematik zurückgebaut
(C_12389). Anzeigenamen kommen ohne konkrete Hostnamen aus. Quelle:
gemILF_PS (Änderung C_12389).

## 9. Prüfregeln für die Sicherheitsprüfung

Schwere: **Fehler**, **Warnung**, **Hinweis**. Alle Regeln gelten in beiden
Modi.

**Zustand**

| ID | Regel | Feld | Schwere | Status | Quelle |
|---|---|---|---|---|---|
| P-1 | Gerät ist ausgefallen | Node `fault` | Fehler | Vereinfachung | keine (Simulation) |
| P-2 | Verbindung ist unterbrochen | Edge `fault` | Fehler | Vereinfachung | keine (Simulation) |
| P-3 | Gesteckte Karte ist abgelaufen | Card `expires`, `simDate` | Fehler | bestätigt | gemSpec_PKI |
| P-4 | Kein Zugang (Konnektor, TI-Gateway) | Node `type` | Warnung | bestätigt | Arch |
| P-5 | Kartenterminal erreicht seinen Zugang nicht (6.0) | Kanten, `pairedWith` | Warnung | bestätigt | gemSpec_KT |
| P-6 | WLAN im selben Segment wie Kartenterminal oder Zugang | Kanten, `vlan` | Warnung | plausibel | DVO |
| P-7 | Gerät ist mit nichts verbunden | Kanten | Hinweis | Vereinfachung | keine |
| P-18 | Zertifikat der gSMC-K abgelaufen | `certExpires`, `simDate` | Fehler | bestätigt | Arch, gemF_Laufzeitverlängerung_gSMC-K, gemSpec_Kon |
| P-22 | HBA oder SMC-B nicht freigeschaltet | PinCard `unlocked` | Fehler | bestätigt | gemILF_PS_AMTS, gemILF_PS |
| P-31 | Kartenterminal mit mehr als einem Zugang verbunden | Kanten | Fehler | bestätigt | gemSpec_KT |
| P-32 | Konnektor und TI-Gateway im selben System | Node `type` | Fehler | Vereinfachung | X-1 |
| P-33 | Zugang ohne Weg ins Internet (weder zum Router noch direkt zum VPN-Zugangsdienst) | Kanten | Fehler | bestätigt | Betriebsarten |

Auslegung (2026-11-11): Die Regeln hängen an Geräten und Kanten,
nicht am „ersten Gerät“. Ein Befund nennt Regel, Schwere, Erklärtext und
die betroffenen Geräte (und Kante). Ungesetzte Felder gelten als
Standardwert (Regelwerk 8), nicht als Verstoß.

- P-1, P-2: Ausfälle melden nur diese Regeln. P-5 und P-33 prüfen die
  Verdrahtung ohne Rücksicht auf Ausfälle, damit ein Ausfall nicht doppelt
  erscheint.
- P-3, P-22: wie K-3 und K-4 (`cardState`). Ablauf am `simDate` gilt noch.
  Eine abgelaufene Karte meldet nur P-3, nicht zusätzlich P-22. Ungesetztes
  `unlocked` zählt als nicht freigeschaltet.
- P-4: nur bei mindestens einem Gerät. Ein ausgefallener Zugang ist
  vorhanden (P-1).
- P-5: gilt für das stationäre eHealth-KT (`kt`), nicht für das mobile
  Kartenterminal (offline) und nicht für CardLink. Ein Terminal ohne
  bestimmbaren Zugang (`zugangOf`, 6.0 samt der Vereinfachung „einziger Zugang“) meldet P-5, sofern es einen Zugang gibt.
- P-6: nur Access Points. Das Segment reicht über Switches und weitere
  Access Points, nicht über Router und Firewall. Gleiches VLAN (ungesetzt:
  „TI“) wie ein Kartenterminal oder Zugang im Segment löst die Warnung aus.
  Das Preset Klinikum meldet sie daher (Access Point im Standard-VLAN).
- P-7: eine unterbrochene Kante zählt als Verbindung, eine Kante zu einem
  unbekannten Knoten nicht.
- P-18: nur der Konnektor. Das TI-Gateway hat keine gSMC-K.
- P-31: zählt die direkten Verbindungen zu Zugängen. Mehrere Pairings sind
  erlaubt (gemSpec_KT TIP1-A_3007), nur gleichzeitige Verbindungen nicht
  (TIP1-A_3067). Auslegung (2026-12-23, Issue #276).
- P-32: ein Befund je System, mit allen Zugängen beider Seiten
  (Ausschlussregel X-1).
- P-33: Weg über Switches, Access Points und Firewalls zu Router oder
  VPN-Zugangsdienst (oder Internet). Primärsysteme und Terminals leiten
  nicht weiter. Je Zugang ein Befund.

**Betrieb**

| ID | Regel | Feld | Schwere | Status | Quelle |
|---|---|---|---|---|---|
| P-16 | Kritisches Update nicht eingespielt, deshalb kein VPN-Tunnel | `updateOk` | Fehler | bestätigt | Arch, gemSpec_Kon |
| P-17 | Zeitabweichung des Zugangs über 3600 s (NTP_MAX_TIMEDIFFERENCE) führt zum Fehlerzustand | `timeOffset` | Fehler | bestätigt | gemSpec_Kon |
| P-17a | Keine Zeitsynchronisation seit 30 Tagen (Warnung) bzw. 50 Tagen (Fehler) | `lastTimeSync`, `simDate` | Warnung / Fehler | bestätigt | gemSpec_Kon |
| P-19 | Lokales Netz ohne Firewall: Konnektor im Parallelbetrieb, oder TI-Gateway bei einem lokalen Netz mit Router. Der Zugang schützt das LAN dann nicht vor dem Internet | `mode`, Router-Knoten, Firewall-Knoten | Warnung | bestätigt | Betriebsarten, gemF_TI-Gateway |
| P-20 | Parallelbetrieb ohne Router | `mode`, Router-Knoten | Fehler | bestätigt | Betriebsarten |
| P-21 | Router-Firewall blockiert IPsec (UDP 500, UDP 4500, ESP), deshalb kein VPN-Tunnel (nicht für das TI-Gateway, Auslegung 2026-11-23, #241) | `ipsecAllowed` | Fehler | bestätigt | gemSpec_VPN_ZugD |
| P-24 | Gerät in anderem VLAN als der Zugang (braucht eine Route) | `vlan` | Hinweis | Vereinfachung | DVO, gemSpec_Kon |
| P-29 | Arbeitsplatz eines Rechners (Fähigkeit `workplace`) keinem Kartenterminal zugeordnet | `workplace` | Warnung | bestätigt | gemILF_PS |
| P-30 | Kartenterminal nicht gepairt, Karten darin sind unsichtbar | `paired` | Fehler | bestätigt | gemSpec_KT, gemSpec_Kon |
| P-34 | Kartenterminal keinem Arbeitsplatz-Rechner (Fähigkeit `workplace`) zugeordnet | `workplace` | Hinweis | plausibel | gemILF_PS |
| P-36 | Zertifikat der gSMC-K läuft in weniger als 180 Tagen ab | `certExpires`, `simDate` | Warnung | bestätigt | gemSpec_Kon |
| P-37 | Verbindung zum Zugang ohne TLS | `tlsClients` | Warnung | bestätigt | gemILF_PS, gemSpec_Kon |
| P-38 | Software läuft in der Cloud und auf einem eigenen Rechner. Neu lässt sich die Verbindung nicht ziehen, Dateien damit öffnen weiterhin (Issue #671) | Kanten | Fehler | Vereinfachung | gemILF_PS |

Auslegung (2026-11-19, Issue #211): P-34 spiegelt P-29. Es meldet jedes
Kartenterminal, dessen Arbeitsplatz (ungesetzt = keinem zugeordnet) kein
Rechner mit Fähigkeit `workplace` führt. Ohne einen solchen Rechner in der
Topologie gibt es keinen Befund (sonst fehlt nur das Gerät), egal welcher
Wert gesetzt ist. P-29 meldet entsprechend jeden Rechner mit ungesetztem
Arbeitsplatz, sobald es ein Kartenterminal gibt.
Status: plausibel.

Auslegung (2026-12-23, Issue #276): Die Spezifikationen kennen keine
Schweregrade. Ein zulässiger Aufbau ist kein Fehler: Der Konnektor kennt Routen
in andere Netze (P-24: gemSpec_Kon TIP1-A_4761), ein Arbeitsplatz kann ohne
Kartenterminal arbeiten (P-29: gemILF_PS Kap. 3.2.1), und gemeinsam genutzte
Terminals sind vorgesehen (P-34: gemILF_PS Kap. 4.4.2.2). P-17 und P-17a gelten nur
für einen Zugang, der online arbeitet (gemSpec_Kon TIP1-A_4789), die Tage zählen ab
der ersten erfolglosen Synchronisierung.

Auslegung (2026-12-23, Issue #284): P-36 gilt wie P-18 nur für den Konnektor und
schweigt nach dem Ablauf. P-37 gilt für Konnektor und TI-Gateway und sperrt keine
Aktion. Dateien ohne `tlsClients` gelten als verschlüsselt. Belege: P-36
gemSpec_Kon Anhang F, P-37 gemILF_PS Kap. 4.1.1.1 und gemSpec_Kon Kap. 2.7.1.

**Geändert gegenüber dem Mockup:** P-16 (statt „Firmware älter als 5“),
P-17 (3600 s statt 5 Minuten), P-19 (SIS im Parallelbetrieb ist erlaubt,
die Regel prüft jetzt die fehlende Firewall). Neu: P-17a, P-31, P-32,
P-33.

## 10. Herausforderungen (entfernt)

Entfernt 2026-11-14 (Issue #151): Die Herausforderungen samt Katalogteil
`challenges` und Einstellung `solvedChallenges` gibt es nicht mehr. Die
Nummer 10 bleibt frei, damit die Verweise auf Abschnitt 11 bis 13 gelten.
Alte Dateien mit `solvedChallenges` laden weiter, das Feld wird ignoriert.

## 11. Modus Einfach und Erweitert

Entschieden 2026-11-04, geändert 2026-11-13 und 2026-12-30 (Issue #551).

| | Einfach | Erweitert |
|---|---|---|
| **Räume, Stockwerke und Gebäude** | ausgeblendet (B-16) | sichtbar und bearbeitbar (Abschnitt 17), samt „Anordnen“ (M-4) |
| **3D-Ansicht und Szenarien** | nein | ja (R-1, S-5) |
| **„Sortieren“** | ja (B-6) | nein |

Alles andere ist in beiden Modi gleich: Topologie, Palette, Geräte,
Verbindungen, Anschlussauswahl (A-3), Geräteeinstellungen (Abschnitt 8),
Prüfregeln (Abschnitt 9) und Aktionen (Abschnitt 6). Der Modus gehört zu den
Einstellungen, nicht zur Topologie. Eine Datei lässt sich in jedem Modus öffnen.
Das Tutorial läuft in beiden Modi und ändert den Modus nicht.

## 12. Offene Fragen

**Entschieden bzw. durch Quellen geklärt**

- [x] Verbots- oder Erlaubnisliste: Erlaubnisliste entscheidet (4.0).
- [x] NFDM/eMP laufen über die Fachmodule im Konnektor, ohne VPN und
  Fachdienst (gemSpec_FM_NFDM, gemSysL_AMTS_A).
- [x] Mobiles KT arbeitet offline, Übergabe per USB (gemSpec_MobKT).
- [x] SIS im Parallelbetrieb ist erlaubt (gemSpec_Kon), P-19 ist umgebaut.
- [x] Zeitgrenzwert 3600 s statt 5 Minuten (gemSpec_Kon).
- [x] eMP braucht eGK und HBA oder SMC-B (gemSysL_AMTS_A).
- [x] VSDM braucht neben der eGK die SMC-B oder den HBA (gemSysL_VSDM).
- [x] IDP über die TI (Issue #338), TI-Messenger über das Internet (2026-11-03).
- [x] Karten sind Zustand des Terminals, ihre Regeln stehen in
  Abschnitt 5.
- [x] PoPP und VSDM 2.0 sind Komponenten.
- [x] Rolle des Konnektors bei E-Rezept und ePA: er signiert, liefert die
  SMC-B-Authentisierung und leitet weiter. Mit dem Fachdienst spricht das
  Primärsystem (gemILF_PS_eRp, Prüfbericht 2026-11-04).
- [x] Prüfungsnachweis als Voraussetzung für Apotheke und ePA ergänzt.
- [x] CardLink und Konnektor stehen im selben Netz oder sind gesichert
  angebunden, ohne direkten Zugriff aus dem Internet auf den Konnektor
  (gemSpec_eHealth-CardLink A_24852, A_24604, Issue #278).
- [x] Modus ändert nie die Topologie, beide Modi zeigen alle Geräte (11).
- [x] Befugnisdauer der ePA: 90 Tage in Praxis und Krankenhaus, 3 Tage in der
  Apotheke (gemSpec_Aktensystem_ePAfueralle, A_23941-01).
- [x] Geschützte Versichertendaten am mobilen KT brauchen HBA oder SMC-B
  (gemSpec_MobKT, Kap. 2.1.1 und 2.1.2).

**Noch offen**

Diese Punkte präzisieren nur die Belege. Die betroffenen Einträge behalten
ihren Status aus den Tabellen (plausibel, Vereinfachung bzw. bestätigt) und
gehen so in den Katalog (abgeschlossen am 2026-11-05). Die Punkte
bleiben hier sichtbar, bis ein Beleg vorliegt.

- [ ] Belege für V-17, V-20 und die Anschlusszahlen der LAN-Geräte.
- [ ] Gültigkeit der eAU-Dienstkennungen ab 2026 prüfen (KIM-DK).
- [ ] Ablauf `epa` gegen gemILF_PS_ePA im Detail prüfen.
- [ ] Netzports mit „offen“ in Abschnitt 3 belegen.

## 13. Presets

Jedes Preset ist eine fertig verbundene Topologie. Jede Kante steht im
Katalog (`presets.json`) und wird in der CI mit `validateConnection` und
gegen die Anschlüsse geprüft (A-5). Karten stecken bereits, damit
Aktionen sofort ausführbar sind. Das Simulationsdatum ist fest
(`simDate` = 2026-11-01), damit Presets und Tests nicht veralten.
Grundlage ist das Mockup, Abweichungen sind markiert.

| Preset | Name im Mockup | Geräte | Karten | Abweichung vom Mockup |
|---|---|---|---|---|
| Arztpraxis | Arztpraxis Dr. Behrens | 1 PC mit 1 PVS (AP-1), 2 eHealth-KT (beide AP-1), 1 Switch, 1 Router, 1 Konnektor, 1 VPN-Zugangsdienst, 1 TI-Messenger-Client, 1 KIM-Clientmodul. Dienste: VSDM, E-Rezept, KIM, TI-Messenger, ePA, IDP. Zentrales Netz mit VZD, Krankenkasse | KT 1: SMC-B, **HBA**. KT 2: eGK. Beide am Arbeitsplatz des PC | HBA ergänzt (sonst kein eRezept). Router ergänzt (Weg ins Internet, P-33). TI-Messenger-Client ergänzt und direkt am TI-Messenger-FD statt am VPN. KIM-Clientmodul, Zentrales Netz mit VZD und Krankenkasse ergänzt, damit KIM und eAU laufen (#359) |
| Apotheke | Apotheke am Markt | 1 PC mit 1 AVS, 1 eHealth-KT, 1 Switch, 1 Router, 1 Konnektor, 1 VPN-Zugangsdienst, 1 CardLink. Dienste: **VSDM**, E-Rezept, **ePA**, IDP | KT: SMC-B, eGK. CardLink: eGK | VSDM ergänzt (Prüfungsnachweis), ePA ergänzt (Medikationsliste), Router und CardLink ergänzt |
| Krankenhaus | Kreiskrankenhaus Nord mit TI-Gateway | 1 Server mit 1 KIS, 2 Arbeitsplatz-PCs (AP-1, AP-2), 2 eHealth-KT (je ein Arbeitsplatz), 2 Switches, **1 Router**, 1 TI-Gateway, 1 TI-Messenger-Client, 1 KIM-Clientmodul. Dienste: VSDM, E-Rezept, KIM, TI-Messenger, ePA, IDP. Zentrales Netz mit VZD, Krankenkasse. Drei Stockwerke: UG (Serverraum, Netzwerkraum), EG (Notaufnahme, Etagenverteiler), 1. OG (Dienstzimmer, Verwaltung) | KT 1: eGK, SMC-B, HBA. KT 2: HBA, eGK, SMC-B | ein Router statt zwei (V-20). TI-Gateway am Router (LAN) ohne VPN-Zugangsdienst, direkt an den Diensten (#241). TI-Messenger-Client ergänzt. Zeigt das TI-Gateway statt Konnektor (X-1). Karten je KT ergänzt, damit die Aktionen jedes Arbeitsplatzes möglich bleiben (#213). KIM-Clientmodul, Zentrales Netz mit VZD und Krankenkasse ergänzt, damit KIM und eAU laufen (#359). Aufteilung in Stockwerke und Räume angenommen (#389) |
| Klinikum | Klinikum St. Anna | 3 Server (je einer für KIS, RIS und LIS), 6 Arbeitsplatz-PCs, 1 Visite-Tablet (AP-1 bis AP-7), 7 eHealth-KT (eines je Arbeitsplatz), 6 Switches, 1 Access Point, 1 Router, 1 TI-Gateway, 1 TI-Messenger-Client, 1 KIM-Clientmodul. Dienste: VSDM, E-Rezept, KIM, TI-Messenger, ePA, IDP. Zentrales Netz mit VZD, Krankenkasse. Vier Stockwerke: UG (Serverraum, Netzwerkraum), EG (Notaufnahme, Patientenaufnahme, Verwaltung), 1. OG (Radiologie, Labor), 2. OG (Station Innere mit Dienstzimmer, Patientenzimmer, Etagenverteiler) | je KT eGK, HBA, SMC-B | Das TI-Gateway hängt per LAN am Router und direkt an den Diensten, ohne VPN-Zugangsdienst (#241). TI-Messenger-Client ergänzt. Je Arbeitsplatz ein KT ergänzt (4 neue) und Karten je KT ergänzt, damit die Aktionen jedes Arbeitsplatzes möglich bleiben (#213). KIM-Clientmodul, Zentrales Netz mit VZD und Krankenkasse ergänzt, damit KIM und eAU laufen (#359) |
| Pflege mobil | Ambulante Pflege, mobiler Zugriff (TI 2.0) | 1 Dienst-Smartphone mit 1 Pflege-Software, 1 KIM-Clientmodul, Internet, 1 TI-Gateway (nur WAN, HSM-B für die Pflege-Software), KIM, ePA und IDP (am TI-Gateway), Zentrales Netz mit VZD, ZETA Guard, PoPP-Service. Vier Zonen. Nur in der Bibliothek | eGK im Smartphone (NFC), HSM-B im TI-Gateway | kein Mockup-Preset (#362). Ohne Token, `simDate` 2026-11-01 |
| Praxis TI 2.0 | Praxis, TI 2.0 im Parallelbetrieb | 1 PC (AP-1) mit 1 PVS, 1 eHealth-KT, 1 Switch, 1 Router, 1 TI-Gateway (LAN an Router und Cloud), Cloud. Dienste: VSDM, E-Rezept, ePA, IDP (TI 1.0), ZETA, PoPP, VSDM 2 (TI 2.0). Vier Zonen. Nur in der Bibliothek | KT: eGK, HBA, SMC-B | kein Mockup-Preset, im Editor gebaut (#244). `simDate` und ZETA-Token auf 2026-11-01 gesetzt. E-Rezept, ePA und IDP ergänzt (#359) |
| KIM Hebamme–Krankenhaus | KIM: Hebamme und Krankenhaus | Hebamme: 1 Dienst-Smartphone mit 1 PVS, 1 KIM-Clientmodul (am PVS), Internet. Rechenzentrum: 1 TI-Gateway (WAN am Internet, HSM-B für das PVS). Krankenhaus: 1 PC (AP-1), 1 KT (SMC-B), 1 Switch, 1 Router (WAN am Internet), 1 Server mit KIS, 1 KIM-Clientmodul (am KIS). TI: KIM-Fachdienst am TI-Gateway, Zentrales Netz mit VZD. Vier Zonen. Nur in der Bibliothek | SMC-B im KT, HSM-B im TI-Gateway, eGK im Smartphone (NFC) | kein Mockup-Preset (#256). Ohne Token und Nachricht, `simDate` 2026-11-01 |
| MVZ | MVZ Stadtmitte, Cloud-PVS | Zwei Standorte mit je 1 PC (AP-1, AP-2), 1 eHealth-KT, 1 Switch, 1 Router. Internet. Rechenzentrum: 1 Cloud-Server mit 1 PVS, 1 KIM-Clientmodul, 1 TI-Gateway (LAN am Cloud-Server, WAN am Internet). Dienste: VSDM, E-Rezept, KIM, ePA, IDP. Zentrales Netz mit VZD, Krankenkasse. Drei Gebäude: Haus A mit UG (Technik, Lager) und EG (Anmeldung, Behandlung, Wartezimmer, Labor), Haus B mit EG (Anmeldung, Behandlung, Wartezimmer, Technik), Rechenzentrum mit EG (Serverraum, TI-Zugang). Eine Zone für die TI. Nur in der Bibliothek | je KT eGK, HBA, SMC-B | kein Mockup-Preset (#361). Beide KT sind mit dem TI-Gateway gepairt. Aufteilung in Gebäude, Stockwerke und Räume angenommen (#431) |
| Pflegeheim | Pflegeheim Lindenhof | 1 PC (AP-1) mit 1 Pflege-Software, 1 KIM-Clientmodul, 1 eHealth-KT, 1 Switch, 1 Router, 1 TI-Gateway. Dienste: VSDM, KIM, ePA, IDP. Zentrales Netz mit VZD. Zwei Zonen. Nur in der Bibliothek | KT: eGK, SMC-B | kein Mockup-Preset (#361). VSDM dient nur als Nachweis für die ePA-Befugnis (plausibel) |
| Apotheke TI 2.0 | Apotheke, E-Rezept mit PoPP (TI 2.0) | 1 PC (AP-1) mit 1 AVS, 1 Standardkartenleser, 1 eHealth-KT, 1 Switch, 1 Router, Internet, 1 TI-Gateway. Dienste: E-Rezept, ePA, IDP (TI 1.0), ZETA, PoPP (TI 2.0). Drei Zonen. Nur in der Bibliothek | Leser: eGK. KT: SMC-B | kein Mockup-Preset (#361). Ohne Token |
| Zwei Kliniken | Zwei Kliniken im Austausch | Zwei Häuser wie das Preset Krankenhaus (AP-1, AP-2 und AP-3, AP-4), jedes mit eigenem KIS, KIM-Clientmodul, TI-Messenger-Client, Router und TI-Gateway. Gemeinsam: VSDM, E-Rezept, KIM, TI-Messenger, ePA, IDP, Zentrales Netz mit VZD, Krankenkasse. Zwei Gebäude. Nur in der Bibliothek | je KT eGK, HBA, SMC-B | kein Mockup-Preset (#636). Szenario „Verlegung“. Aufteilung in Stockwerke und Räume angenommen |
| Onkologische Praxis und Apotheke | Onkologische Praxis und Apotheke | Praxis: 1 PC (AP-1) mit 1 PVS. Apotheke: 1 PC (AP-2) mit 1 AVS. Je 1 KIM-Clientmodul, 1 eHealth-KT, 1 Switch, 1 Router, 1 Konnektor. Gemeinsam: 1 VPN-Zugangsdienst, VSDM, E-Rezept, KIM, ePA, IDP, Zentrales Netz mit VZD. Zwei Gebäude. Nur in der Bibliothek | KT der Praxis: eGK, HBA, SMC-B. KT der Apotheke: SMC-B | kein Mockup-Preset (#638). Szenario „Infusion aus der Apotheke“ |
| Praxis TIaaS | Arztpraxis mit TIaaS | Wie Praxis, der Konnektor steht als `konrz` im Rechenzentrum: Switch, Firewall, Router, per VPN in sein LAN. Dienste hängen am Zentralen Netz. Drei Zonen | wie Praxis, beide KT mit dem Konnektor gepairt | kein Mockup-Preset (#646). Begleitkarte führt zum TI-Gateway (#648) |
| Krankenhaus mit KIS beim Anbieter | Kreiskrankenhaus mit KIS beim Anbieter | Wie Krankenhaus, KIS und KIM-Clientmodul auf einem Cloud-Server, TI-Gateway am Cloud-Server und am Internet | wie Krankenhaus | kein Mockup-Preset (#647) |

Auslegung (2026-11-21, #225), Startansicht und Bibliothek: Die Startansicht
zeigt „Leer starten“, die ersten drei Presets aus `presets.json` und die
Kachel „Preset-Bibliothek“. Die Bibliothek unter `#/presets` zeigt alle
Presets. Neue Presets werden hinten angehängt und erscheinen nur dort.

Auslegung (2026-12-24, #405), Modus: Jedes Preset gehört zu einem Modus
(`mode` in `presets.json`). Beim Öffnen gilt
dieser Modus, danach lässt er sich frei wechseln. Erweitert ist ein Preset mit
Stockwerken, Räumen oder Gebäuden (B-16). Alle anderen sind Einfach (Issue #551).

Auslegung (2027-01-01, Issue #665), Rechenzentrum TI: Jedes Preset im Modus
Erweitert stellt die Dienste der TI in das Gebäude „Rechenzentrum TI“ mit den
Räumen TI-Zugang (TI-Gateway, VPN-Zugangsdienst), Fachdienste und Zentrale
Dienste. Das ersetzt die Angaben zu diesen Geräten in der Tabelle. Im MVZ bleibt
das TI-Gateway beim Anbieter der Cloud. Internet und Krankenkasse bleiben
außerhalb. Status: Vereinfachung, die Dienste haben in Wirklichkeit
verschiedene Betreiber und Standorte. In der 3D-Ansicht sind Kabel zwischen zwei
Häusern auch zu sehen, wenn beide geschlossen sind (R-6, R-15).

Auslegung (2027-01-01, Issue #651), Modus: Jede Preset-Karte in Startansicht und
Bibliothek nennt ihren Modus, die Bibliothek filtert auch danach.

Auslegung (2027-01-01, Issue #649): Die Bibliothek ordnet nach `group` in
`presets.json`: Praxis, Apotheke, Pflege, Krankenhaus, Klinikum und Szenarien
zwischen Einrichtungen. Klinik-Campus, Uniklinik, Hebamme mobil und Reha-Klinik
sind entfallen.

Auslegung (2027-01-01, Issue #648): Eine Aufgabe gilt auch als erledigt, wenn ein
Gerät entfernt ist, zwei Gerätetypen verbunden sind, Kartenterminals mit einem
Zugangstyp gepairt sind oder eine Aktion über einen Zugangstyp lief.

Auslegung (2026-12-24, #363), Begleitkarte: Beim Öffnen eines Presets mit
Eintrag in `guides.json` erscheint eine Karte mit Mittelpunkt, Aufgaben und
mindestens einem Fehler zum Zeigen. Eine Aufgabe gilt als erledigt, wenn
eine Aktion ohne Problem durchlief, eine Aktion an einem Gerät gesperrt ist,
eine Prüfregel anschlägt oder eine Prüfregel nicht mehr anschlägt. Der Haken
bleibt bis zum nächsten Öffnen und wird nicht gespeichert. Die CI prüft, dass
beim Öffnen nichts erledigt ist und alle Aufgaben der Reihe nach lösbar sind.

Ein neues Preset braucht einen Eintrag in `guides.json` (#364): zwei Sätze zum
Mittelpunkt, die wichtigen Geräte, mindestens eine Aufgabe und mindestens einen
Fehler. Die Handgriffe zu den Fehlern stehen in `guides.test.ts`. Ohne Eintrag
schlägt die CI fehl. Nicht ausdrücklich Belegtes kennzeichnet der Text.

Auslegung (2026-12-24, Issue #376): Jede SMC-B und jedes HSM-B in einem Preset
trägt die passende Einrichtungsart (K-14). Das MVZ zählt als Arztpraxis
(Vereinfachung).

Quelle: Mockup (`design/mockup/TI Visualizer.dc.html`, `PRESETS`). Belege
für die einzelnen Verbindungen siehe Abschnitt 4.2.

## 14. Linienführung mit Gelenkpunkten (FR-23)

Neu 2026-11-14 (Issue #137, Teil 1 in #163). Eine Verbindung lässt sich manuell
anpassen: Sie kann Gelenkpunkte tragen, die der Nutzer verschiebt (Bedienung
folgt in eigenen Issues).

| ID | Regel |
|---|---|
| L-1 | Eine Verbindung hat optional `waypoints`: eine Liste von Punkten (höchstens 20) in Weltkoordinaten, geordnet von `ends[0]` nach `ends[1]`. |
| L-2 | Ohne `waypoints` läuft die Linie automatisch nach der Kantenführung (Kurve, Rechtwinklig). Dateien ohne Gelenkpunkte laden unverändert. |
| L-3 | Mit `waypoints` läuft die Linie als Linienzug durch die Punkte. Sie verlässt jedes Gerät an der Seitenmitte, die dem nächsten Gelenkpunkt zugewandt ist. Die Kantenführung gilt dann nicht. |
| L-4 | Nur die gewählte Verbindung zeigt ihre Gelenkpunkte als Griffe. Ohne Gelenkpunkte zeigt sie einen Griff in der Mitte; Ziehen legt den ersten Punkt an. |
| L-5 | Griffe lassen sich mit der Maus ziehen (ein Rückgängig-Schritt beim Loslassen) und per Pfeiltaste um 10 verschieben (ein Schritt je Taste). |
| L-6 | Die gewählte Verbindung zeigt zwischen je zwei Punkten bzw. Endpunkten einen Einfüge-Griff in der Abschnittsmitte. Ziehen fügt dort einen Punkt ein (ein Rückgängig-Schritt beim Loslassen); Eingabetaste legt ihn auf dem Griff an, Pfeiltasten legen ihn um 10 versetzt an. Ziehen an der Linie selbst fügt im nächsten Abschnitt ein und folgt der Maus. Erst ab 4 Pixeln Mausbewegung zählt es als Ziehen, ein Klick legt nichts an (L-4). Die Trefferfläche der Griffe ist größer als ihre Darstellung. Danach hat der neue Punkt den Fokus. |
| L-7 | Ein Gelenkpunkt wird per Doppelklick oder Entf/Rücktaste bei Fokus entfernt (ein Rückgängig-Schritt). Fällt der letzte Punkt weg, läuft die Linie wieder automatisch (L-2). |
| L-8 | Bei 20 Gelenkpunkten (L-1) gibt es keine Einfüge-Griffe mehr. |
| L-9 | Hauptbedienung: Die Detailansicht einer Verbindung mit Gelenkpunkten zeigt den Knopf „Gelenkpunkte zurücksetzen“, ergänzend bietet das Kontextmenü „Linienführung zurücksetzen“. Beides entfernt alle Gelenkpunkte in einem Rückgängig-Schritt; die Linie läuft wieder automatisch (L-2). Ohne Gelenkpunkte fehlen Knopf und Eintrag (kein deaktivierter Knopf). |
| L-10 | Das Zurücksetzen ist per Tastatur erreichbar: Menütaste oder Umschalt+F10 an der fokussierten Verbindung öffnet das Kontextmenü (D10). Der Knopf im Detail ist per Tab erreichbar. Ein eigenes Kürzel gibt es nicht. |
| L-11 | Der Export (Datei) enthält die Gelenkpunkte und damit die angepasste Linienführung; beim Öffnen laufen die Linien wieder so. Ein Bildexport existiert nicht. |
| L-12 | Das Simulationspaket läuft auf einer Verbindung mit Gelenkpunkten entlang der sichtbaren Linie (L-3), in Laufrichtung des Pakets; ohne Gelenkpunkte auf dem automatischen Weg (L-2). |
| L-13 | Beim Einfügen kopierter Verbindungen (FR-16) bleiben die Gelenkpunkte erhalten und werden um denselben Versatz verschoben wie die Geräte der Kopie, damit die Kopie dieselbe Linienführung hat (Koordinaten wie bei Geräten auf ±`LIMITS.coord` begrenzt). |

Auslegung (2026-11-15, Issue #165): Kein eigenes Tastenkürzel zum Zurücksetzen. Einzelbuchstaben wären gegen WCAG 2.1.4 riskant, Strg+Umschalt+R ist im Browser belegt; das per Tastatur erreichbare Kontextmenü genügt (D10). Die Tastaturbedienung der Griffe (Auswählen per Tab, Pfeiltasten, Einfügen, Entfernen) ist mit L-5 bis L-7 bereits umgesetzt. Quelle: `quellen.md` enthält keine Vorgabe zur Linienführung; Orientierung ist Issue #137/#165.

Auslegung (2026-11-15, Issue #170): Beim versetzten Einfügen (EditShortcuts, FR-16) verschiebt sich jeder Gelenkpunkt um den Versatz der Geräte, sonst läge die Linie der Kopie nicht mehr zwischen den Kopien der Geräte. Kopierbar sind nur Verbindungen zwischen gewählten Geräten, ihre Punkte werden mitkopiert. Quelle: `quellen.md` enthält keine Vorgabe zur Linienführung; Orientierung ist Issue #137/#170.

Auslegung (2026-11-14, Issue #168): Der Fokus wandert nach Einfügen auf den neuen Punkt, nach Entfernen auf den Nachbarpunkt (ohne Punkte auf den Einfüge-Griff), damit die Tastaturbedienung nicht abreißt. Quelle: `quellen.md` enthält keine Vorgabe zur Linienführung; Orientierung ist die Anforderung in Issue #137/#168.

Auslegung (2026-11-14): `waypoints` ist ein optionales Feld, daher bleibt
`schemaVersion` 1 und eine Migration entfällt. Ältere Dateien sind gültig,
ältere Programmstände verwerfen das Feld beim Öffnen. Die Koordinaten
unterliegen demselben Limit wie Geräte (`LIMITS.coord`).

## 15. Rückgängig-Leiste (Issue #173)

Neu 2026-11-15. Die Schritte-Historie (D25) hat ein eigenes Bedienfeld.

| ID | Regel |
|---|---|
| U-1 | Auf der Fläche stehen die Knöpfe „Einen Schritt zurück“ und „Einen Schritt vor“, ihre Lage regelt M-16. Beide sind im Plan immer sichtbar. |
| U-2 | Gibt es keinen Schritt zurück bzw. vor, ist der jeweilige Knopf deaktiviert. Während die Simulation die Fläche sperrt, sind beide deaktiviert. |
| U-3 | Strg+Z geht einen Schritt zurück, Strg+Y und Strg+Umschalt+Z einen vor (macOS: ⌘Z und ⌘⇧Z), auch in der 3D-Ansicht. In Textfeldern, Dialogen und Menüs gilt das Rückgängig des Browsers. |

Auslegung (2026-12-25, Issue #441): Die Kürzel gelten seit Issue #441 und ersetzen die Auslegung vom 2026-11-15. Sie sind Kombinationen mit Strg oder ⌘, WCAG 2.1.4 betrifft nur einzelne Zeichen.

## 16. Isometrische Ansicht (entfernt)

Die 3D-Ansicht (Abschnitt 18) ersetzt sie seit Issue #414. Die Regeln I-1 bis I-8 gelten nicht mehr.

## 17. Räume, Stockwerke und Gebäude (Issues #385 bis #389, #395 bis #398, #404, #408, #409, #415)

Neu 2026-12-24. Eine Zone kann ein Raum, ein Stockwerk oder ein Gebäude sein. Alle drei ordnen nur die Darstellung, Verbindungsregeln und Sicherheitsprüfung kennen sie nicht.

| ID | Regel |
|---|---|
| B-1 | Eine Zone hat optional die Art `raum` oder `stockwerk`. Die Leiste „Zone zeichnen“ bietet beide an, danach steht die Art fest (Issue #554). Räume haben Wände und eine Tür, Stockwerke tragen ihren Namen links neben der Fläche. Beide sind rechteckig. |
| B-2 | Ein Stockwerk hat eine Ebene von -9 bis 99, 0 ist das Erdgeschoss. Ein neues Stockwerk kommt über das höchste seines Gebäudes (B-17), unterhalb des untersten gezeichnet bekommt es die nächsttiefere Ebene. Das erste ist das Erdgeschoss. Ohne eigenen Namen heißt es nach seiner Ebene (EG, 1. OG, UG). Im Detailpanel steigt und fällt die Ebene in Schritten, eine Ebene mit einem Stockwerk darüber oder darunter ist gesperrt. |
| B-3 | Ein Raum gehört zu dem Stockwerk, in dem seine Mitte liegt, ein Gerät ebenso (wie FR-15). Ob der Inhalt beim Verschieben mitzieht, zeigt und schaltet ein Schloss über der rechten oberen Ecke der gewählten oder überfahrenen Zone (Issue #555): geschlossen und rot zieht er mit, offen und grün bewegt sich nur die Zone. Es ist bei jedem Zoom gleich groß. Neue Räume, Stockwerke und Gebäude beginnen geschlossen, einfache Zonen offen. |
| B-4 | Am unteren Rand eines Stockwerks liegt der Flur (zwischen zwei Raumreihen nach B-20), am rechten der Steigschacht. Verbindungen zwischen Räumen laufen durch den Flur, Verbindungen zwischen Stockwerken zusätzlich senkrecht durch den Schacht, bei verschieden breiten Stockwerken dort, wo beide einen haben. Eigene Gelenkpunkte (L-3) haben Vorrang, Funk läuft direkt, ebenso Verbindungen aus Stockwerken hinaus, die zu keinem gezeichneten Gebäude gehören (sonst B-19). |
| B-5 | `kind` und `level` sind optionale Felder, `schemaVersion` bleibt 1. Ältere Dateien sehen unverändert aus. |
| B-6 | „Sortieren“ gibt es nur im Modus Einfach (Issue #523). Es ist gesperrt, sobald es einen Raum oder ein Stockwerk gibt, weil es die Räume auflösen würde. |
| B-7 | Gibt es ein Stockwerk, zeigt eine Leiste „Alle“ und die Stockwerke von oben nach unten. Ein gewähltes Stockwerk erscheint allein als Grundriss und füllt die Fläche. Wird ein Gerät oder eine Zone außerhalb gewählt oder ein Gerät außerhalb angelegt, wechselt die Ansicht dorthin. Die Wahl steht nicht in der Datei. |
| B-8 | Im Grundriss enden Verbindungen zu anderen Stockwerken im Steigschacht. Daneben steht, zu welchem Gerät und Raum sie führen, ein Klick darauf öffnet dieses Stockwerk. Verbindungen aus dem Gebäude hinaus heißen „Außerhalb“, der Klick zeigt wieder alles. |
| B-9 | Entfällt mit der isometrischen Ansicht (#414). In der 3D-Ansicht gilt R-2. |
| B-10 | Entfällt mit der isometrischen Ansicht (#414). In der 3D-Ansicht gelten R-2 und R-5. |
| B-11 | Läuft im Grundriss eine Simulation, zeigt die Ansicht das Stockwerk des Geräts, das das Paket zuletzt erreicht hat. Im Einzelschritt, am Ende und bei reduzierter Bewegung zählt das Ziel des Schritts. Außerhalb des Gebäudes bleibt das letzte Stockwerk stehen, kommt das Paket von außen, zählt das nächste Gerät im Haus. Geräte des Schritts außerhalb, die direkt an das Stockwerk anschließen, sind im Plan mit ihrer Leitung zu sehen und ersetzen die Verweise (B-8). Läuft das Paket zwischen zwei Stockwerken, zeigt der Plan so lange das ganze Haus. Mit „Alle“ wechselt kein Stockwerk. In der 3D-Ansicht gilt dasselbe (R-9). |
| B-12 | Entf oder Rücktaste, das Detailpanel und das Kontextmenü entfernen eine gewählte Zone, einen Raum oder ein Stockwerk. Die Geräte bleiben stehen. Raum und Stockwerk lassen sich auch „Samt Inhalt“ entfernen: mit ihren Geräten, deren Verbindungen und beim Stockwerk mit seinen Räumen. Jede Aktion ist ein Rückgängig-Schritt, während der Simulation ist sie gesperrt. |
| B-13 | Entfällt mit der isometrischen Ansicht (#414). In der 3D-Ansicht gilt R-7. |
| B-14 | Die Tür eines Raums liegt auf einer der vier Wände, dort am Anfang, in der Mitte oder am Ende. Im Detailpanel wählt man sie an einem kleinen Grundriss. Ohne Angabe liegt sie unten rechts. Ein Raum lässt sich waagerecht und senkrecht spiegeln, Tür, Geräte und Gelenkpunkte zwischen ihnen spiegeln mit. Ein Stockwerk lässt sich nur waagerecht spiegeln: Räume und Geräte tauschen die Seiten, Flur und Steigschacht bleiben. Spiegeln ist ein Rückgängig-Schritt und auch in der 3D-Ansicht möglich. `door` ist ein optionales Feld, `schemaVersion` bleibt 1 (B-5). |
| B-15 | Ein Gebäude hat optional ein Treppenhaus oder einen Fahrstuhl. Die Wahl steht im Detailpanel eines Stockwerks, gilt für alle Stockwerke des Gebäudes und für neue. Der Weg liegt rechts oben am Stockwerk neben dem Steigschacht, in der 3D-Ansicht als Turm bis zum nächsten Stockwerk. Die Knöpfe ▲ und ▼ zeigen das nächste Stockwerk darüber oder darunter, wie die Stockwerkleiste (B-7). Kabel laufen nur durch den Steigschacht (B-4). `access` ist ein optionales Feld, `schemaVersion` bleibt 1 (B-5). |
| B-16 | Räume, Stockwerke, Gebäude und alles, was zu ihnen gehört (B-1 bis B-22), gibt es nur im Modus Erweitert. Einfach zeigt Geräte, Verbindungen und einfache Zonen ohne Gebäude. Die Topologie behält Räume und Stockwerke in beiden Modi (Abschnitt 11), „Sortieren“ bleibt deshalb in Einfach gesperrt (B-6). Wer in Einfach eine Datei mit Gebäude öffnet, bekommt einen Hinweis auf den Modus Erweitert. |
| B-17 | Eine Topologie kann mehrere Gebäude enthalten: eine Zone der Art `gebaeude` mit eigenem Namen. Ein Stockwerk gehört zu dem Gebäude, in dem seine Mitte liegt. Stockwerke außerhalb gelten zusammen als ein Gebäude. Jedes Gebäude zählt seine Ebenen selbst (B-2) und hat ein eigenes Treppenhaus oder einen eigenen Fahrstuhl (B-15). Verschieben und „Samt Inhalt entfernen“ nehmen Stockwerke, Räume und Geräte mit. In der 3D-Ansicht steht jedes Gebäude für sich (R-2). |
| B-18 | Bei mehreren Gebäuden zeigt die Stockwerkleiste (B-7) darüber eine Zeile für die Gebäude. Ein gewähltes Gebäude erscheint allein und füllt die Fläche, erst dann stehen seine Stockwerke in der Leiste. Stockwerke ohne Gebäude stehen bei „Alle“. Wechselt die Ansicht wegen einer Auswahl oder der Simulation (B-7, B-11), bleibt es bei einem gewählten Gebäude bei ganzen Gebäuden. |
| B-19 | Eine Verbindung aus einem gezeichneten Gebäude hinaus läuft durch Flur und Steigschacht in das Erdgeschoss und verlässt das Gebäude dort am Hausanschluss, auf der Seite des Ziels. Zwei Gebäude haben keinen gemeinsamen Steigschacht. Die Verweise (B-8) nennen bei einem Ziel in einem anderen Gebäude dessen Namen. |
| B-20 | Räume können sich gegenüberliegen. Liegt zwischen zwei Raumreihen eines Stockwerks ein freier Streifen von mehr als 48 px Höhe, ist er der Flur, bei mehreren der breiteste. Kabel laufen aus beiden Reihen dorthin und weiter zum Steigschacht. Ein neuer Raum unterhalb des Flurs bekommt seine Tür oben, jeder andere unten (B-14). |
| B-21 | Ein Gebäude hat eine Art: Praxis, Klinik oder Rechenzentrum. Sie bestimmt Fassade, Dach und Symbol in der 3D-Ansicht (R-15), nicht die Regeln. Ohne Wahl erkennt die App sie, der erste Hinweis zählt: Name, Beschreibung, Einrichtungsart einer SMC-B im Gebäude (K-14), nur Geräte ohne Arbeitsplatz (Rechenzentrum), mindestens drei Stockwerke (Klinik), sonst Praxis. In Name und Beschreibung zählt das erste Wort mit einem Hinweis, in einem zusammengesetzten Wort sein hinterer Teil: Eine Krankenhausapotheke ist keine Klinik. Das Detailpanel nennt den Grund. Eine Wahl von Hand schaltet das Erkennen aus, der Schalter „Automatisch erkennen“ nimmt sie zurück. Nur die gewählte Art steht in der Datei. |
| B-22 | Ein neu gezeichnetes Gebäude enthält ein Erdgeschoss, beides ist ein Rückgängig-Schritt (Issue #557). Das Detailpanel des Gebäudes nennt seine Stockwerke. „Obergeschoss hinzufügen“ und „Keller hinzufügen“ setzen das nächste Stockwerk über das oberste oder unter das unterste, so groß wie dieses. Fehlt der Platz, wächst das Gebäude nach unten. Was unter ihm liegt, rückt nach, Flächen daneben bleiben mit ihrem Inhalt stehen. |
| B-23 | Eine Zone hat eine von 13 Standardfarben oder eine eigene Farbe als `#rrggbb` (Issue #556). Standardfarben passen sich dem hellen und dunklen Design an, eine eigene bleibt gleich. Plan, Detailpanel und 3D-Ansicht zeigen sie, bei Stockwerken und Gebäuden als Tönung. Neutral lässt sie, wie sie sind. `tone` nimmt beides auf, `schemaVersion` bleibt 1 (B-5). |
| B-24 | Ein Klick auf den Namen einer Zone im Plan macht ihn bearbeitbar, nach dem Aufziehen ist er es sofort (Issue #554). Enter und Verlassen übernehmen, Esc verwirft. Mit der Tastatur geht es über Tab an der gewählten Zone oder das Feld „Name“ im Detailpanel. Auf schmalen Fenstern öffnet das Detailpanel erst danach, es läge sonst über dem Namen. |

Auslegung (2026-12-30, Issue #558): Es gibt nur drei Fassaden. Krankenhaus, Vorsorge und Reha sowie Pflege zählen als Klinik, Apotheke, Hebamme und alle übrigen Einrichtungen als Praxis. Eine HSM-B zählt nicht, weil sie im Rechenzentrum steckt und einer anderen Einrichtung gehört.

Auslegung (2026-12-24, Issue #385): `quellen.md` enthält keine Vorgabe zur Gebäudedarstellung. Orientierung ist Issue #385.

## 18. 3D-Ansicht (Issues #410, #421)

Neu 2026-12-25. Die 3D-Ansicht zeigt dieselbe Topologie als Szene, die sich drehen lässt.

| ID | Regel |
|---|---|
| R-1 | Die 3D-Ansicht gibt es nur im Modus Erweitert, der Wechsel nach Einfach führt zurück zum Plan. „3D-Ansicht“ in der Zoomleiste oder „3D“ im Menü „Ansicht“ (M-3) öffnet die Szene, „Zum Plan“ führt zurück. Dort sind Verschieben und Verbinden, Zonen zeichnen und ihre Größe, Gelenkpunkte, Ablegen und Einfügen gesperrt, nur ganze Gebäude lassen sich bewegen (R-10). Detailpanel, Löschen, Rückgängig und die Simulation bleiben bedienbar. Minimap, „Zone zeichnen“ und der Hinweis auf Befunde entfallen, Rückgängig (U-1) erscheint nur mit gewähltem Gebäude (Auslegung 2026-12-26). Statt der Palette steht links die Leiste „Aktionen“ (R-20). Die Ansicht steht nicht in der Datei. Drehen und Zoomen gehen mit Maus, Finger und den Knöpfen hinter „Drehen und zoomen“, „Übersicht“ und „Von oben“ stellen den Blick ein, der Inhalt füllt dann mindestens 80 Prozent der Breite oder Höhe neben Begleitkarte, Detailpanel und Leisten. Die 3D-Bibliothek lädt erst beim Öffnen. Ohne WebGL erscheint ein Hinweis. |
| R-2 | Jedes Gebäude steht dort, wo sein Erdgeschoss im Plan liegt. Die Stockwerke eines offenen Hauses (R-15) liegen übereinander, das unterste steht auf dem Boden, damit auch das Untergeschoss zu sehen ist. Der Regler „Abstand“ unten stellt den Abstand ein, solange ein Haus mit mehreren Stockwerken offen ist, er steht nicht in der Datei. Mit ihm wachsen Raum- und Außenwände (Auslegung 2026-12-26). Alles außerhalb eines Gebäudes steht auf dem Boden. |
| R-3 | Ein Raum hat eine Bodenfarbe nach seiner Farbe (B-23), Wände und eine offene Tür an der eingestellten Stelle (B-14). Ein Gerät hat die Farbe seiner Kategorie und eine einfache Form nach seinem Symbol im Katalog: Bildschirm, Serverschrank, flaches Gerät mit Anschlüssen, Gerät mit Antennen, Terminal mit Karte, Tablet, Wolke, für alles Übrige ein flacher Block. Zentrale Dienste außerhalb der Häuser sind Betriebsgebäude (R-17). Die Formen sind sinnbildlich, nicht maßstäblich. Eine einfache Zone ist eine flache Markierung am Boden. |
| R-4 | Wände sind nur von innen sichtbar. Die Wand zwischen Kamera und Raum verdeckt deshalb aus keiner Richtung den Blick. |
| R-5 | Ein gewähltes Gebäude oder Stockwerk (B-7, B-18) bleibt kräftig, alles andere wird blass. Die Stockwerke darüber sind ausgeblendet. Blasse Häuser und ein einzelnes Stockwerk haben keine Außenwände. Beim Wechsel passt sich die Kamera ein und behält ihre Blickrichtung. |
| R-6 | Verbindungen behalten Farbe, Breite und Strichart aus dem Plan, gestörte sind rot. Sie laufen am Boden durch Flur, Steigschacht und Hausanschluss (B-4, B-19), eigene Gelenkpunkte gelten nur im Plan. WLAN läuft direkt. Ein Kabel aus dem gewählten Stockwerk oder Gebäude hinaus bleibt kräftig. |
| R-7 | Namen von Gebäuden, Stockwerken, Räumen, Zonen und Geräten stehen immer aufrecht und überdecken sich nicht. Fehlt der Platz, bleibt vom Gerät das Symbol, Unwichtigeres entfällt. Gewähltes und Fokussiertes geht vor. Blasse Elemente haben keinen Namen, Geräte erst nach R-8. |
| R-8 | Ein Klick auf ein Element oder seinen Namen wählt es, ein Klick daneben hebt die Auswahl auf. Ein Klick bis 18 Pixel neben ein Gerät trifft es. Unter der Maus leuchten Gerät, Kabel und geschlossenes Haus auf, das Gerät zeigt seinen vollen Namen. Geräte mit möglichen Aktionen tragen eine runde Marke mit Stiel. Gerätenamen erscheinen nur unter der Maus, mit Fokus, bei Auswahl, bei einer Störung und im aktuellen Schritt. Ein gewähltes Gerät mit Aktionen öffnet die linke Leiste (R-20), ein Gerät oder Kabel ohne Aktionen das Detailpanel. Sonst öffnet das Detailpanel per Klick auf „Auswahl“ und zeigt dann das Gewählte (M-1, Auslegung 2026-12-27). Rechtsklick öffnet am Zeiger dasselbe kleine Menü wie im Plan (M-8), am Haus nur „Haus öffnen“ oder „Haus schließen“; Zonen entfernt das Menü nur im Plan (B-12, Auslegung 2026-12-26). Die Namen sind Schaltflächen und per Tastatur erreichbar. Gewähltes trägt einen Umriss, ein Kabel wird breiter. |
| R-9 | Die Simulation (Abschnitt 7) läuft in der 3D-Ansicht wie im Plan: Das Paket folgt dem Kabel durch Flur, Schacht und Hausanschluss. Die Teilstrecke und die Geräte des Schritts sind hervorgehoben, die Namen dieser Geräte bleiben sichtbar. Die Kamera zeigt je Teilstrecke Absender, Kabel und Empfänger und fährt am Ende zurück in die Übersicht. Wer selbst dreht oder zoomt, behält die Kamera bis zur „Übersicht“ oder zum nächsten Start. Ist ein Stockwerk gewählt, folgt die Ansicht dem Paket (B-11). Bei reduzierter Bewegung bleibt die Kamera stehen, und es steht statt des Pakets „Aktueller Schritt“ am Gerät. |
| R-10 | Ein gewähltes Gebäude lässt sich in der 3D-Ansicht ziehen, auch an seinem Namen, und mit dem Regler „Drehen“ um die Mitte seines Erdgeschosses drehen, nach beiden Seiten bis 180 Grad. Pfeiltasten auf dem Namen verschieben es, mit Umschalt in größeren Schritten. Versatz und Drehung stehen in der Datei, der Plan ändert sich nicht. Verschiebt man das Gebäude im Plan, zieht es im Raum mit. Jede Änderung ist ein Rückgängig-Schritt, „Wie im Plan“ setzt beides zurück. Während der Simulation ist es gesperrt. |
| R-11 | Gebäude stehen in der 3D-Ansicht nicht ineinander. Überschneidet sich ein gezogenes oder gedrehtes Gebäude mit einem anderen, steht das an seinem Namen und in der Leiste. Treppenhaus und Fahrstuhl zählen mit. Beim Loslassen rückt es an die nächste freie Stelle, mit einem schmalen Streifen Abstand, als ein Rückgängig-Schritt. Pfeiltasten, „Drehen“ und „Wie im Plan“ verhalten sich genauso. |
| R-12 | Stockwerke, Wände, Treppen und Geräte werfen einen weichen Schatten auf Boden und Stockwerke, Blasses (R-5) nicht. Wände werfen ihn nur, wo ihre sichtbare Seite zur Sonne zeigt (R-4). Die Sonne steht fest, sie dreht sich nicht mit der Kamera. |
| R-13 | „Als Bild speichern“ legt den sichtbaren Ausschnitt der 3D-Ansicht als PNG ab, mit doppelter Auflösung und dem Farbschema der Ansicht. Namen und das Paket der Simulation sind im Bild, Leisten und Panels nicht. |
| R-14 | Räume bekommen schlichte Möbel nach ihrem Namen: Wartezimmer Stühle, Behandlung, Ambulanz, Sprechzimmer und Notaufnahme eine Liege, Anmeldung, Aufnahme und Empfang einen Tresen, Patientenzimmer und Station Betten, Verwaltung, Dienstzimmer und Büro einen Schreibtisch. Alle anderen Räume bleiben leer. Möbel stehen an der Wand und nur, wo weder Gerät noch Tür ist, sonst entfallen sie. Sie gehören zum Raum, ein Klick darauf wählt ihn. Auslegung (2026-12-25): Die Zuordnung ist eine Annahme zur Orientierung, sie steht nicht in der Datei. |
| R-15 | Ein Haus ist geschlossen oder offen. Geschlossen zeigt es Außenwände mit Fenstern, eine Haustür und ein Dach, seine Stockwerke liegen dicht übereinander, Untergeschoss, Räume und Geräte sind nicht zu sehen. Offen fehlt das Dach, die Wände zur Kamera sinken, die übrigen verbinden die Stockwerke. Ein Klick auf Wand oder Dach wechselt, ebenso „Öffnen“ und „Schließen“ am gewählten Gebäude. Beim Start sind alle Häuser geschlossen (Auslegung 2026-12-26). Das Haus eines gewählten Geräts und die Häuser der laufenden Simulation sind immer offen. Der Zustand steht nicht in der Datei. |
| R-16 | Die Häuser stehen auf einer Wiese mit eigenem Grundstück. Eine Straße entsteht von selbst: gerade, neben allen Häusern und Geräten, mit möglichst kurzen Wegen zu den Haustüren. Die Haustür liegt in der Wand, die zur Straße zeigt, nie am Treppenhaus. Nach dem Loslassen eines verschobenen oder gedrehten Hauses folgen Straße, Weg und Umgebung (R-18). Ohne Haus gibt es keine eigene Straße. Im dunklen Farbschema ist Abend, die Fenster leuchten. |
| R-17 | Zentrales Netz, Zugang zur TI, Fachdienste und Krankenkasse sind außerhalb der Häuser kleine Betriebsgebäude in der Farbe ihrer Kategorie: runder Bau für das zentrale Netz, Tor für TI-Gateway und VPN-Zugangsdienst, Bürobau für die übrigen. Dienste der TI, die nah beieinander stehen, teilen sich ein umrandetes Gelände. Internet und Krankenkasse stehen für sich. Jeder Dienst behält ein eigenes Gebäude, weil die Dienste verschiedene Betreiber haben. |
| R-18 | Um alles Eigene liegt eine Umgebung, auch beim Planen. Zur Wahl stehen im Menü „Ansicht“ (M-3) „Ohne“, „Ländlich“ mit viel Grün und wenigen Häusern, „Ort“, „Stadt“ mit vielen Häusern und Straßen und „Berge“. Die Wahl steht in der Datei der Topologie und lässt sich rückgängig machen, ohne Angabe gilt „Ort“. Während einer Simulation ist sie gesperrt. „Ohne“ zeigt nur Wiese und Straße nach R-16. Dieselbe Topologie zeigt immer dieselbe Umgebung. Nichts davon steht auf Häusern, Zonen, Geräten, Kabeln oder Wegen, direkt neben Eigenem wachsen nur Büsche. Bei reduzierter Bewegung steht sie sofort da. Sie ist nicht wählbar. |
| R-19 | Beim Abspielen eines Szenarios (Abschnitt 19) zeigen Figuren, wer unterwegs ist: Rettungswagen, Patient im Bett oder zu Fuß, Personal an jedem Arbeitsplatz des Szenarios. Sie gehen über Straße, Weg, Haustür, Flur und Zimmertür, zwischen Stockwerken über den Steigschacht. Bleibt der Patient zurück und braucht die Aktion seine eGK, bringt eine Pflegekraft die Karte. Häuser mit Arbeitsplätzen des Szenarios sind geöffnet. Unterwegs folgt die Kamera der Strecke, bis jemand selbst dreht, und Namen anderer Geräte sind ausgeblendet. Bei reduzierter Bewegung stehen die Figuren sofort am Ziel. Sie sind nicht wählbar. |
| R-20 | Die Leiste „Aktionen“ der 3D-Ansicht öffnet per Klick (M-1) und zeigt ohne gewähltes Gerät alle möglichen Aktionen oder ein Thema, mit Suche über alle. Unter der Maus leuchten die Geräte auf, an denen die Aktion möglich ist. Ein Klick spielt sie ab. Kommen mehrere Geräte infrage, öffnen sich deren Häuser, die Kamera zeigt diese Geräte neben dem Menü (R-9 bleibt), und der nächste Klick auf eines davon spielt sie dort ab. Ein zweiter Klick auf die Aktion oder ein anderes Gerät bricht ab. Mit gewähltem Gerät zeigt sie nur dessen Aktionen, gesperrte eingeklappt mit Begründung. Während der Simulation ist sie gesperrt (Auslegung 2026-12-26). |
| R-21 | An die Straße aus R-16 schließen Querstraßen an, in Ort und Stadt auch Parallelstraßen. Jede Straße ist mit ihr verbunden. Jedes Nachbarhaus steht an einer Straße, zeigt mit der Haustür zu ihr und hat eine Zufahrt. Nachbarhäuser sind blass, nach hinten blasser, hohe stehen erst mit Abstand zu eigenen Häusern. Ort und Stadt haben Gehwege, die Stadt Zebrastreifen. |
| R-22 | Das Gelände ist unter allem Eigenen und entlang der Straßen eben, dahinter beginnen Hügel. In „Berge“ stehen einzelne Gipfel mit Fels und Schnee. Kein Hügel verdeckt die eigenen Häuser. Pflanzen und Nachbarhäuser stehen auf der Höhe des Geländes. |
| R-23 | Außer in „Ohne“ fahren Autos rechts auf den Straßen, halten Abstand und lassen einander an Kreuzungen vor. Menschen gehen auf Gehwegen und zu den eigenen Haustüren. Kommt im Szenario der Rettungswagen, halten Autos in seiner Nähe am Rand der Hauptstraße. Die Wege zu den Haustüren gehören dann den Figuren (R-19). Bei reduzierter Bewegung stehen alle still. Sie bewegen sich mit höchstens 30 Bildern je Sekunde und ohne neue Schatten, auf langsamen Geräten mit weniger. Dauert ein Bild im Schnitt länger als eine Achtelsekunde oder hat das Gerät keine Grafikkarte, bleiben sie stehen. |
| R-24 | Außer in „Ohne“ liegt hinter der Umgebung ein Himmel. Er beginnt am hinteren Rand des Geländes und wird nach oben blau, am Abend (R-16) dunkel mit Sternen. Er zeigt sich nur, wenn das Bild über das Gelände hinausreicht. Weit hinten stehen flache Wolken. Sie ziehen langsam und stehen unter denselben Bedingungen still wie Autos und Menschen (R-23). Keine Wolke verdeckt die eigenen Häuser. Himmel und Wolken sind auch im gespeicherten Bild (R-13). |

Auslegung (2026-12-25, Issues #472 bis #476): Fassaden, Gelände, Straße und Umgebung dienen der
Orientierung. Sie sind keine Aussage über echte Gebäude oder Standorte der Dienste.

Auslegung (2026-12-30, Issues #564 bis #568): Die Umgebung steht in der Datei, weil sie zum Projekt
gehört. „Ort“ ist die Vorgabe, weil er der bisherigen Darstellung am nächsten kommt. Der Hubschrauber
trägt kein Rotes Kreuz, das Zeichen ist geschützt.

Auslegung (2026-12-25, Issue #421): `quellen.md` enthält keine Vorgabe zur räumlichen Darstellung. Orientierung ist Issue #410.

## 19. Szenarien (Issues #477 bis #479)

Neu 2026-12-25. Ein Szenario verbindet Aktionen zu einer Geschichte.

| ID | Regel |
|---|---|
| S-1 | Ein Szenario hat einen Namen und Kapitel. Ein Kapitel ist eine Ankunft (Rettungswagen, Hubschrauber oder zu Fuß), eine Aktion an einem Arbeitsplatz oder ein Ende (Weg nach Hause oder stationäre Aufnahme), jeweils mit kurzem Text. Szenarien stehen in der Datei der Topologie, Änderungen lassen sich rückgängig machen. Höchstens 20 Szenarien mit je 30 Kapiteln. |
| S-2 | Beim Abspielen folgt je Kapitel auf den Weg die Aktion im Player (Abschnitt 7). Danach beginnt das nächste Kapitel. Anhalten, zum nächsten Kapitel gehen, ein Kapitel direkt wählen und beenden ist jederzeit möglich. Alles läuft auch im Plan. |
| S-3 | Vor jeder Aktion gelten die Voraussetzungen aus Abschnitt 6. Ist die Aktion nicht möglich, fehlt das Gerät oder kommt ein Schritt nicht weiter, hält das Szenario an und nennt den Grund. Passen mehrere Kartenterminals, gilt das erste. |
| S-4 | Im Editor schlägt ein auf der Fläche oder in der Liste gewählter Arbeitsplatz seine Aktionen vor. Auch eine zurzeit nicht mögliche Aktion lässt sich aufnehmen, so lassen sich Störungen zeigen. Während einer Simulation ist der Editor gesperrt. Solange der Editor offen ist, nimmt auch ein Klick auf eine Aktion in der Liste „Aktionen“ sie als Kapitel auf und startet nichts. Fehlt die Ankunft, fragt der Editor danach und setzt sie an den Anfang. Nach dem ersten Kapitel bietet der Editor Aktionen an und „Beenden“ mit „Zu Fuß nach Hause“ oder „Stationär aufnehmen“. Hat das Szenario ein Ende, entfällt „Beenden“, neue Aktionen kommen davor. |
| S-5 | Szenarien gibt es nur im Modus Erweitert. In Einfach bleiben sie in der Datei. |
| S-6 | Der Hubschrauber landet auf dem Dach der Klinik, in der der Patient behandelt wird, sonst auf der ersten Klinik mit Landeplatz. Einen Landeplatz hat eine große Klinik mit mindestens drei Stockwerken ab dem Erdgeschoss. Ohne ihn ist die Ankunft im Editor gesperrt, beim Abspielen hält das Szenario an, beides nennt den Grund. In 3D bleibt das Haus bis nach dem Abflug geschlossen (R-15). Die Trage geht zum Aufzug auf dem Dach und kommt im nächsten Kapitel auf der Station aus dem Aufzug. Der Hubschrauber blinkt nicht. |
| S-7 | Im Modus Erweitert steht im Plan neben dem Logo der Knopf „Szenario“, er öffnet die Karte. Auf dem Handy öffnet sie der Eintrag in der Leiste (M-2), in der 3D-Ansicht der Knopf unten. |
| S-8 | Die stationäre Aufnahme nennt ein Zimmer in einem Haus der Art Klinik (B-21). Gibt es keines, ist die Wahl gesperrt, fehlt das Zimmer beim Abspielen, hält das Szenario an, beides nennt den Grund. In 3D wird der Patient im Bett in das Zimmer gebracht und bleibt dort. |
| S-9 | Ein Kapitel kann ein Ziel haben, wenn seine Aktion eines zulässt (Abschnitt 7, Austausch). Das geöffnete Kapitel bietet dafür das Feld „Ziel“ an, ohne Angabe gilt „Ohne Ziel“. Die Liste nennt das Ziel hinter dem Arbeitsplatz. Fehlt das Ziel im Plan, hält das Szenario an und nennt den Grund. |

Personen und Wege sind Erzählung und haben keinen Einfluss auf die Regeln. Die Karte weist darauf hin.

Auslegung (2026-12-25, Issue #477): `quellen.md` enthält keinen Ablauf einer Notaufnahme. Das
Szenario „Notaufnahme“ im Klinikum ist ein Beispiel. Belegt sind seine Aktionen, jede läuft mit
ihren eigenen Regeln und Quellen.

## 20. Menüs und Anordnen (Issues #524, #525)

Neu 2026-12-27. Links und rechts steht je eine Leiste mit Symbolen und ihren Namen, sie klappen aus einer Insel aus (M-20).

| ID | Regel |
|---|---|
| M-1 | Ein Symbol öffnet per Klick genau sein eigenes Menü, ein zweiter Klick, Escape oder ein Klick auf die Fläche schließt es. Mauszeiger und Fokus öffnen kein Menü. Links zeigt „Alle“ jede Kategorie, ein anderes Symbol nur seine, in der 3D-Ansicht gilt das für die Themen der Aktionen (R-20). Die Suche geht immer über alle. Angeheftet bleibt ein Menü offen, ohne die Fläche zur Seite zu schieben. |
| M-2 | Rechts stehen „Auswahl“, „Ansicht“ und „Sicherheit prüfen“ (M-18), darunter hinter einer Trennlinie „Szenario“ und „Begleitkarte“, die ein eigenes Fenster öffnen. Ein Klick auf ein Gerät, eine Verbindung oder eine Zone öffnet „Auswahl“ (in der 3D-Ansicht gilt R-8). Endet die Auswahl, schließt nur dieses Menü. |
| M-3 | „Ansicht“ wechselt zwischen Plan und 3D (R-1), blendet unter „Einblenden“ ein und aus und stellt unter „Linien“ Führung und Beschriftung um. Die Minimap gibt es nur im Plan, eingeschaltet erscheint sie nur, solange jemand verschiebt oder zoomt. In 3D steht dort die Wahl der Umgebung (R-18). |
| M-4 | „Anordnen“ im Menü „Ansicht“ hat drei Knöpfe (M-5 bis M-7), nur im Modus Erweitert und nur im Plan. Während der Simulation sind sie gesperrt. Jeder Klick ist ein Rückgängig-Schritt, ohne Wirkung erscheint nur ein Hinweis. |
| M-5 | „Stockwerke bündig“ gibt den übereinander liegenden Stockwerken eines Hauses dieselbe linke Kante und Breite. Sie werden nur breiter, Räume und Geräte bleiben stehen. Was danach in der Fläche liegt, gehört zum Stockwerk (B-3). Liegen in einem Stapel zwei Stockwerke auf einer Ebene, bleibt er unverändert. |
| M-6 | „Leitungen begradigen“ führt Linien mit eigenen Gelenkpunkten waagerecht und senkrecht. Die Geräte bleiben stehen, automatische Linien (L-2) unverändert. |
| M-7 | „Gebäude in Reihe“ stellt die Gebäude mit Inhalt in ihrer Reihenfolge von links nach rechts und mit gleichem Abstand nebeneinander, die Unterkanten der Erdgeschosse auf einer Linie. Versatz und Drehung in der 3D-Ansicht (R-10) entfallen dabei. Was rechts der Gebäude stand, bleibt rechts. Was unter einem Gebäude läge, rückt unter die Reihe. |
| M-8 | Im Plan zeigt „Auswahl“ bei einem Gerät mit Aktionen die Bereiche „Aktionen“ und „Details“ und beginnt bei „Aktionen“. Gesperrte Aktionen stehen mit Grund eingeklappt darunter. Ein Gerät ohne Aktionen zeigt nur die Details. Das Kontextmenü eines Geräts zeigt keine Aktionen, nur „Details“, das diese Karte öffnet, und „Ausfall simulieren“. In der 3D-Ansicht gilt R-20. Unter 1100 px Breite öffnet eine neue Auswahl ihr Menü als Überlagerung. |
| M-9 | „Verbinden“ in der Auswahl eines Geräts startet eine Verbindung wie ein Klick auf seinen Anschlusspunkt, danach genügt ein Klick auf das Zielgerät. Beim Start schließt das Menü, damit das Ziel frei liegt. Ziehen von Punkt zu Punkt bleibt möglich. Nur im Plan, während der Simulation gesperrt. |
| M-10 | Bei Bedienung mit dem Finger sind Knöpfe mindestens 44 Pixel groß, Anschluss- und Gelenkpunkte haben größere Trefferflächen. Mit der Maus bleiben die Größen. |
| M-11 | Auf dem Handy (bis 700 Pixel breit oder quer) passt die Kopfzeile in eine Zeile, Speicherstand, Modus, Lexikon, Farbschema und Hilfe liegen hinter „Weitere Einstellungen“. Die Menüs stehen unten, ihr Inhalt öffnet als Fläche von unten, quer an der Seite. Minimap und Zoomstufe entfallen. Während der Simulation bleiben nur Fläche und Ablauf. |
| M-12 | Mit Touchscreen schaltet „Mehrere auswählen“ das Antippen um: Es wählt Geräte dazu oder ab, Zonen und Verbindungen bleiben außen vor. Ziehen verschiebt alle gewählten Geräte. Statt der Zoomleiste stehen „Kopieren“, „Einfügen“ und „Fertig“. Nur im Plan, der Start einer Simulation beendet sie. Umschalt+Ziehen bleibt, Strg+C und Strg+V gelten auch für mehrere Geräte. |
| M-13 | Die Kopfzeile sitzt auf Startseite, im Lexikon und unter 1100 Pixel Breite deckend am oberen Rand (sonst M-15), in der installierten App auch hinter der Statuszeile. Eine Fußzeile gibt es nicht, Fläche und Leisten reichen bis zum unteren Rand. „Legende“, „Tastaturkürzel“ und „Impressum“ stehen in der Kopfzeile hinter „Hilfe“ und öffnen je ein Fenster, auf der offenen Fläche außerdem „Einführung“ (M-24) und „Alle Hinweise“ (M-25). Bei Bedienung mit dem Finger fehlt „Tastaturkürzel“ dort, „?“ auf einer angeschlossenen Tastatur öffnet das Fenster weiterhin. |
| M-14 | Ein Gerät lässt sich mit der Maus oder dem Finger aus der Palette auf die Fläche ziehen und landet dort, wo es losgelassen wird. Mit dem Finger beginnt das Ziehen seitlich und schräg sofort, senkrecht nach kurzem Halten. Senkrechtes Wischen scrollt sonst eine lange Palette, Antippen fügt in der Mitte hinzu. Beim Ziehen gibt die Palette die Fläche frei und schließt nach dem Ablegen. Loslassen außerhalb der Fläche ändert nichts. |
| M-15 | Über 1100 Pixel Breite füllen Plan und 3D-Ansicht das ganze Fenster. Kopfzeile, Leisten und die Symbole links und rechts schweben als Inseln darüber. Ein Menü öffnet als Karte neben seiner Insel, so hoch wie sein Inhalt, lange Listen rollen in der Karte. Kommt darunter noch Inhalt, laufen Karte und Symbolleiste unten aus, die Karte zeigt mit der Maus zusätzlich einen Scrollbalken. „Übersicht“ lässt Platz für Inseln und Leisten. Die Begleitkarte beginnt eingeklappt neben dem Logo. |
| M-16 | Die Leisten oben rechts und unten links sehen gleich aus: eine Form, Knöpfe ohne eigenen Rahmen. Gewählte Felder tragen die Akzentfarbe. Die Diskette ist kein Knopf, sie zeigt nur den Stand, ob seit der letzten gespeicherten oder geöffneten Datei etwas geändert wurde. Der Stand bleibt als Hinweis und für Vorlesehilfen. „Rückgängig“, „Wiederholen“ und „Mehrere auswählen“ (M-12) stehen über 1100 Pixel Breite unten links in der Leiste, darunter oben links. |
| M-17 | Die Karten für Tutorial, Begleitkarte und Szenario weichen den Leisten aus: Neben der offenen linken Leiste stehen sie rechts, beim Abspielen enden sie über dem Ablauf. Auf dem Handy öffnet die Palette von unten über der Karte. Ist der Text länger als die Karte, rollt nur er: Kopf und Knöpfe bleiben stehen, Scrollbalken und Auslauf wie in M-15. Quer auf dem Handy rollt die ganze Karte. |
| M-18 | „Sicherheit prüfen“ öffnet als Menü, der Plan bleibt sichtbar und bedienbar. Oben steht die Anzahl der Fehler, Warnungen und Hinweise. Ein Befund klappt für Erklärung und Quelle auf, dann sind seine Geräte im Plan umrandet, bei einer Verbindung ihre beiden Enden. „Im Plan zeigen“ rückt sie ins Bild, in der 3D-Ansicht wählt es das erste Gerät. Unter 1100 Pixel Breite schließt das Menü dabei. Der Knopf mit der Anzahl der Befunde auf der Fläche öffnet dasselbe Menü. |
| M-19 | Über 1100 Pixel Breite bleiben „Zone zeichnen“, der Knopf mit den Befunden und die Stockwerkleiste stehen, wenn eine Karte öffnet. Sie weichen nur aus, wenn die Karte bis zu ihnen hinaufreicht, die Stockwerkleiste nur so weit wie nötig. „Zone zeichnen“ klappt per Klick auf und wie jedes Menü mit einem zweiten Klick, Escape oder einem Klick auf die Fläche zu. Rechts schließt dabei eine nicht angeheftete Karte. |
| M-20 | Über 1100 Pixel Breite sind alle Leisten eingeklappt je eine kleine runde Insel mit einem Symbol: links die Palette im Plan und „Aktionen“ in der 3D-Ansicht, rechts Auswahl und Ansicht. Mauszeiger, Antippen, Enter oder Leertaste klappen die Insel nach oben und unten zur Leiste aus, der Name steht rechts neben dem Symbol. Sie klappt ein, sobald der Mauszeiger oder der Fokus sie verlässt, nach dem Antippen nach 3 Sekunden ohne Berührung, außerdem mit Escape oder einem Klick auf die Fläche. Solange ein über sie geöffnetes Menü offen ist, bleibt sie ausgeklappt, links auch mit angeheftetem Menü. Öffnet eine Auswahl oder der Knopf mit den Befunden das Menü oder ist es rechts angeheftet, steht es neben der eingeklappten Insel. Während der Simulation ist die Insel „Aktionen“ grau und klappt nicht aus. Beim Ziehen eines Geräts gibt sie mit der Karte die Fläche frei. |
| M-21 | Im Lexikon stehen Komponenten und Aktionen als Kacheln im Raster, unter „Alle“ nach Kategorie in einklappbaren Gruppen. Über 1100 Pixel Breite bleibt die Erklärung beim Scrollen im Bild und rollt in sich. Steht sie unter der Liste, führt ein Klick auf eine Kachel zu ihr. |
| M-22 | „Lexikon“ in der Kopfzeile öffnet die Lexikon-Seite an der zuletzt gezeigten Stelle, Reiter, Eintrag und Suche bleiben gespeichert. Auf der Seite einer Aktion pinnt „Im Canvas anpinnen“ sie als Fenster rechts an die Arbeitsfläche, eine zur Zeit, auch über ein Neuladen. Eine neu geöffnete Fläche (Preset, Datei, Tutorial, leer) hat nichts angepinnt. Ist etwas angepinnt, öffnet „Lexikon“ diese Aktion. Beim selben Eintrag stehen Rollstand und Kategorie wie zuletzt. Solange es offen ist, ist der Knopf hervorgehoben und eine Spitze des Fensters zeigt auf ihn. Es lässt sich einklappen und lösen. Komponenten haben kein solches Fenster. Auf der leeren Fläche führt „Möchtest du etwas bauen?“ zu den Aktionen. |
| M-23 | Das angepinnte Fenster zeigt das Schaubild des Beispielaufbaus von oben nach unten, gemessen am eigenen Aufbau: Vorhandenes grün mit ✓, Fehlendes rot und gestrichelt mit ✗, Ausgefallenes gelb mit ⚡. Startet die Aktion, steht „Im Canvas ausführen“ da, bei mehreren Geräten je Gerät ein Knopf. Läuft sie nur bis zu einem Ausfall (#652), heißt er „Bis zum Ausfall ausführen“. Ohne Geräte bleibt das Schaubild neutral. |
| M-24 | Beim ersten Öffnen der Fläche erscheint einmal je Browser die Einführung: Begrüßung und acht Schritte, die je ein Element scharf und umrandet zeigen, alles andere ist unscharf. Sie gilt ab dem Erscheinen als gesehen. „Überspringen“ zeigt danach einmal einen Hinweis auf „Hilfe“, dort startet „Einführung“ sie erneut. Fragen beim Öffnen und das Tutorial gehen vor, am Handy und in der Ansicht erscheint sie nicht. Pfeiltasten blättern, Escape schließt. Schritte zu Elementen, die es in dieser Ansicht nicht gibt, fallen weg. |
| M-25 | Die Hilfe-Übersicht zeigt alle Hinweise auf einmal, unter 1100 Pixel Breite als Liste. Sie öffnet nie von selbst, nur mit Strg+H (auf dem Mac ⌃H) auf der Fläche oder „Alle Hinweise“ im Menü „Hilfe“. Strg+H, Escape und „Schließen“ beenden sie. |

Auslegung (2026-12-30, Issue #596): Die 3 Sekunden gelten nur für den Finger. Die Maus kann die Leiste
verlassen, dann klappt sie gleich ein.

Auslegung (2026-12-30, Issue #585): Aktionen startet man nur noch in der Karte „Auswahl“ (M-8) und in
der Leiste „Aktionen“ der 3D-Ansicht (R-20). Mit der Tastatur führt Umschalt+F10 und „Details“ dorthin.

Auslegung (2026-12-30, Issue #546): Eine angeheftete Karte zählt bei „Übersicht“ nicht als Rand,
Geräte können unter ihr liegen. Sonst verkleinerte das Anheften den Plan.

Auslegung (2026-12-27, Issue #525): Die Gebäude richten sich am Erdgeschoss aus, nicht an der
Oberkante. In der 3D-Ansicht steht ein Haus dort, wo sein Erdgeschoss liegt (R-2), und stünde
sonst bei verschieden vielen Stockwerken versetzt.

## 21. Ansicht und Teilen (Issues #578 bis #581)

Neu 2026-12-30. Die Ansicht zeigt ein Projekt und spielt es ab, zum Beispiel für Kunden am Handy. Modelliert wird im Editor.

| ID | Regel |
|---|---|
| H-1 | Die Ansicht zeigt nur Plan oder 3D und die Leiste zum Abspielen. Nichts lässt sich auswählen, verschieben, verbinden oder löschen. Paletten, Details, Sicherheitsprüfung, Begleitkarten und Erklärtexte fehlen. Sie erscheint für jede Adresse mit `#/ansehen/` und auf dem Handy ohne Link (H-8). |
| H-2 | Oben stehen der Name des Projekts und „Mehr“ mit Teilen, Kopie bearbeiten, Startseite, Impressum und Farbschema. Unten steht die Leiste, quer auf dem Handy in einer Zeile. „Übersicht“ hält beide frei. |
| H-3 | Die Leiste startet den vorgegebenen Ablauf, sonst das erste Szenario oder die erste mögliche Aktion. „Alle Abläufe“ nennt Szenarien und jede jetzt mögliche Aktion einmal, solange die Liste offen ist, hält der Ablauf an. Beim Abspielen stehen dort Ablauf, Schritt und Fortschritt, bei einer Störung auch ihr Grund. Bei einem Szenario hat der Balken je Kapitel einen Abschnitt, der sich mit jedem Schritt füllt. Anhalten, vor und zurück gehen jederzeit, angehalten läuft der gewählte Schritt einmal. Wege eines Szenarios (S-2) dauern im Plan nur zwei Sekunden, dort ist dabei nichts zu sehen. Es gelten die Regeln aus Abschnitt 6 und 7. |
| H-4 | Passt der Plan auf einem schmalen Bildschirm nicht lesbar ins Bild, fährt die Ansicht mit dem Paket von Gerät zu Gerät. Wer selbst verschiebt, zoomt oder „Übersicht“ wählt, behält seinen Ausschnitt, bis er „Paket folgen“ wählt oder ein neuer Ablauf beginnt. Am Ende steht wieder der ganze Plan da. In 3D gilt R-9. |
| H-5 | „Teilen“ öffnet ein Fenster mit QR-Code, Link und Datei. Vorher lassen sich Name, Ablauf und Plan oder 3D wählen. Der QR-Code trägt das Logo der App, als Bild ist er eine Karte mit dem Namen des Projekts. Braucht das Projekt den ganzen Platz, entfällt das Logo. Ist das Projekt für einen QR-Code zu groß, bleiben Link und Datei. Das Fenster weist darauf hin, dass jeder mit Link, Code oder Datei das Projekt ansehen und kopieren kann. „Datei speichern“ ist der Weg zum Speichern: Im Browser ist es jedes Mal ein neuer Download, nur die Desktop-App schreibt in die einmal gewählte Datei zurück (Issue #669). Die Einstellungen kommen auf Wunsch mit, der Speicherstand (M-16) gilt danach als gespeichert. Strg+S (macOS: ⌘S) öffnet das Fenster beim Reiter „Datei“. |
| H-6 | Link und QR-Code enthalten das ganze Projekt gepackt in der Adresse hinter `#`. Schon geteilte Links und Codes öffnen sich auch in neueren Versionen. Auf der Startseite der Ansicht und bei einem nicht lesbaren Link lädt eine neue Version von selbst, ein gezeigtes Projekt unterbricht sie nicht. Es geht nicht an einen Server. Der Link zeigt immer auf die öffentliche Adresse der App. |
| H-7 | Ein Link wird geprüft wie eine Datei, auch nach dem Entpacken gilt die Grenze von 1 MB. Ein beschädigter Link nennt den Grund. Die Ansicht sichert nichts: Der gesicherte Stand des Editors bleibt liegen, „Kopie bearbeiten“ fragt vor dem Ersetzen nach ihm. |
| H-8 | Als Handy gilt ein Gerät mit Fingerbedienung, dessen kürzere Seite unter 600 Pixel misst. Dort beginnt die App mit Beispiel, Datei und dem Hinweis, dass Modellieren am Handy nicht empfohlen ist. „Trotzdem modellieren“ öffnet nach einer Rückfrage den Editor, „Nur ansehen“ und „Zurück“ führen wieder in die Ansicht. Wer einen Link öffnet, sieht den Hinweis nicht. |

Auslegung (2026-12-30, Issue #578): Passen für eine Aktion mehrere Kartenterminals, nimmt die Ansicht
das erste, wie S-3. Eine Rückfrage würde beim Vorführen stören.
