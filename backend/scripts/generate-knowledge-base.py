"""Generate the fictional helpdesk policies used by the sample knowledge base."""
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak

PAGES = {
    "vpn-troubleshooting": (
        "VPN troubleshooting", "KB-101",
        [
            ("Connect to the company VPN", [
                ("Requirements", "Connect to the internet first. Use a managed device and the company VPN client. The demonstration company uses the profile named Northstar-Remote. The gateway name is vpn.northstar.example, a fictional address for this training guide."),
                ("Windows connection steps", "Open the VPN client from the Start menu. Select Northstar-Remote and click Connect. Sign in through the company identity portal and approve the MFA prompt you initiated. Verify the client says Connected before opening internal tools."),
                ("macOS connection steps", "Open the VPN client from Applications. Select Northstar-Remote, click Connect, and complete the identity portal sign-in. If macOS asks for permission to add a VPN configuration, allow the company-signed client under System Settings. Verify the client says Connected."),
                ("If the gateway is unreachable", "Check whether a regular public website loads. Disconnect and reconnect Wi-Fi, then restart the VPN client once. Try a different trusted network if available. A gateway timeout with working internet can indicate a server or network issue."),
            ]),
            ("Diagnose failures and escalate", [
                ("Authentication errors", "If the message says authentication failed, verify that the company account is active and that the identity portal login works. Use the password-reset guide if the account is locked. Unexpected MFA prompts should be declined and reported."),
                ("Connected, but internal tools fail", "Confirm the client still shows Connected. Close and reopen the internal application. On macOS, disconnect and reconnect the VPN once. On Windows, restart the VPN client. Do not change company-managed DNS or firewall settings."),
                ("Support escalation", "If a gateway timeout or internal-access failure persists after these checks, create an IT support ticket. Include operating system, VPN client status, error message, approximate time, and troubleshooting steps tried. Do not include passwords, tokens or MFA codes."),
                ("Priority", "For a single-user VPN outage blocking work, the demo IT team uses normal priority. For two or more employees reporting the same gateway outage, report the number affected so IT can investigate a wider incident."),
            ]),
        ],
    ),
    "wifi-connectivity": (
        "Wi-Fi connectivity", "KB-102",
        [
            ("Connect to an office network", [
                ("Network names", "Northstar-Staff is the fictional corporate Wi-Fi network for managed employee devices. Northstar-Guest is for visitors and provides public internet access only. Company internal tools require Northstar-Staff or the VPN."),
                ("Windows setup", "Open Settings > Network & internet > Wi-Fi. Turn Wi-Fi on, choose Northstar-Staff, and follow the managed sign-in prompt. Confirm the network status is Connected."),
                ("macOS setup", "Open System Settings > Wi-Fi. Turn Wi-Fi on, select Northstar-Staff, and follow the managed sign-in prompt. Confirm the selected network has a connected indicator."),
                ("Certificate prompts", "Accept a network certificate only when it is the verified company-managed certificate. If you see an unexpected certificate warning, stop connecting and contact IT. Do not install a certificate sent by chat or email."),
            ]),
            ("Troubleshoot slow or unavailable Wi-Fi", [
                ("No connection", "Confirm airplane mode is off. Toggle Wi-Fi off for 10 seconds and back on. Move to a location with a stronger signal and try reconnecting. Test another trusted network if available."),
                ("Connected, but no internet", "Try opening a public website. If only internal services fail, check the VPN or Staff network. If all sites fail, reconnect once and check whether nearby colleagues have the same issue."),
                ("When to escalate", "Create a ticket if connectivity is still unavailable after reconnecting or if multiple employees are affected. Include location or room, network name, device OS, approximate time, and error. Never include Wi-Fi credentials."),
                ("Guest network", "Guests should use Northstar-Guest. Guest connectivity does not provide access to corporate printers, shared files or internal applications."),
            ]),
        ],
    ),
    "password-and-account-access": (
        "Password and account access", "KB-103",
        [
            ("Reset a forgotten password", [
                ("Self-service reset", "Use the company identity portal at identity.northstar.example (fictional). Select Forgot password, enter the company account identifier on the portal, and complete the registered recovery method. Never enter credentials into a chat assistant."),
                ("Password policy", "The demo organization requires at least 14 characters. Prefer a unique passphrase and do not reuse a personal or previous work password. Store credentials only in the approved password manager."),
                ("Lockout", "The demo account locks for 15 minutes after five consecutive failed sign-in attempts. Wait for the lockout window or use the self-service reset. Repeated attempts can extend the problem."),
                ("After a reset", "Sign out of the affected application and sign back in with the new password through the identity portal. Update the approved password manager entry. Do not share your password with IT."),
            ]),
            ("Recover account and MFA access", [
                ("Lost authenticator device", "If the registered MFA device is unavailable, stop repeated sign-in attempts. Use a previously registered recovery method if available. Otherwise open an account-access support ticket for identity verification."),
                ("Unexpected MFA prompt", "Decline any prompt you did not initiate, then report it to IT. If you suspect unauthorized account activity, use the verified company identity portal to reset your password when possible."),
                ("What IT needs", "Provide only account-access symptoms, approximate time, application, and whether recovery methods are available. IT will perform identity verification through an approved channel."),
                ("Temporary codes", "IT support never requests your existing password, recovery code, authentication token or one-time MFA code through chat or a ticket."),
            ]),
        ],
    ),
    "email-troubleshooting": (
        "Email troubleshooting", "KB-104",
        [
            ("Email client access and sync", [
                ("Webmail check", "The demo company uses mail.northstar.example (fictional). Open webmail using the identity portal. If webmail works but the desktop client does not, the issue may be local to that client."),
                ("Windows and macOS clients", "Verify the device has internet access. Close and reopen the approved mail client. Check that Offline Mode is disabled and sign in again through the company identity portal if prompted."),
                ("Messages not syncing", "Check the Outbox and the last synchronization time. If the client is offline, reconnect and manually refresh. Do not delete the account or its local data without IT guidance."),
                ("Attachment limit", "The demo mail system allows messages up to 25 MB including attachments. Larger files should be shared using the approved company file-sharing tool with appropriate access permissions."),
            ]),
            ("Mail delivery, storage and suspected phishing", [
                ("Delivery errors", "Check the recipient address and read the delivery error. If the mailbox is full, remove unwanted messages and empty Deleted Items using company retention guidance. Avoid sending the same failing message repeatedly."),
                ("Mailbox quota", "The demo mailbox quota is 20 GB. A quota warning appears at 18 GB. Archive or remove unnecessary messages, subject to retention requirements, before requesting a quota review."),
                ("Suspicious messages", "Do not open unexpected links or attachments. Use the mail client's Report Phishing action. If you interacted with the message, notify IT and describe the action taken."),
                ("Escalation", "If webmail and the desktop client both fail, create a ticket with the time, error wording and whether incoming or outgoing messages are affected. Do not paste confidential email contents."),
            ]),
        ],
    ),
    "software-installation-policy": (
        "Software installation policy", "KB-105",
        [
            ("Install approved applications", [
                ("Software catalog", "The demo organization provides a fictional Northstar Software Center on managed Windows and macOS devices. Employees can install listed applications without submitting a ticket."),
                ("Approved catalog examples", "The sample catalog includes a web browser, PDF reader, code editor, company VPN client, approved password manager and collaboration client. Applications receive updates through the managed catalog."),
                ("Windows installation", "Open Northstar Software Center from Start. Select an approved application and click Install. Keep the device connected to power and the internet until the status shows Installed."),
                ("macOS installation", "Open Northstar Software Center from Applications. Select the approved application and click Install. Do not bypass security warnings or install applications from unverified download links."),
            ]),
            ("Request unavailable software", [
                ("Approval requirements", "Software outside the approved catalog requires an IT support ticket before installation. Provide the software name, official vendor URL, business purpose, operating system, and requested version if known."),
                ("Administrator access", "Standard employees do not receive permanent administrator access. IT reviews any installation that requires elevated privileges. Never download an unofficial installer to bypass the managed catalog."),
                ("Review timing", "The demo IT team reviews new software requests within three business days. Security and licensing requirements may extend review time. Approval is required before IT installs or grants temporary elevation."),
                ("Failure escalation", "If catalog installation fails, provide software name, operating system, error and attempted steps. Do not reinstall repeatedly or disable endpoint protection."),
            ]),
        ],
    ),
}

OUTPUT = Path(__file__).resolve().parents[1] / "knowledge-base"
OUTPUT.mkdir(exist_ok=True)
NAVY = colors.HexColor("#172D45")
TEAL = colors.HexColor("#0F766E")
GRAY = colors.HexColor("#5A6B7A")

styles = {
    "label": ParagraphStyle("label", fontName="Helvetica-Bold", fontSize=10, textColor=TEAL, leading=14),
    "title": ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=27, leading=32, textColor=NAVY),
    "section": ParagraphStyle("section", fontName="Helvetica-Bold", fontSize=16, leading=20, textColor=NAVY),
    "heading": ParagraphStyle("heading", fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=TEAL),
    "body": ParagraphStyle("body", fontName="Helvetica", fontSize=11, leading=17, textColor=NAVY, alignment=TA_LEFT),
}

def footer(canvas, document):
    width, _ = A4
    canvas.setStrokeColor(colors.HexColor("#D6E0E5"))
    canvas.line(52, 55, width - 52, 55)
    canvas.setFont("Helvetica", 9)
    canvas.setFillColor(GRAY)
    canvas.drawString(52, 38, "Northstar IT Helpdesk  |  Fictional demonstration knowledge base")
    canvas.drawRightString(width - 52, 38, str(document.page))

for slug, (title, reference, pages) in PAGES.items():
    document = SimpleDocTemplate(str(OUTPUT / (slug + ".pdf")), pagesize=A4,
                                 rightMargin=52, leftMargin=52, topMargin=55, bottomMargin=73,
                                 title=title, author="Northstar IT Helpdesk")
    story = []
    for page_number, (section, entries) in enumerate(pages):
        if page_number:
            story.append(PageBreak())
        story.extend([
            Paragraph(f"NORTHSTAR IT  /  {reference}  /  DEMO POLICY", styles["label"]),
            Spacer(1, 13),
            Paragraph(title, styles["title"]),
            Spacer(1, 9),
            Paragraph(section, styles["section"]),
            Spacer(1, 24),
        ])
        for heading, body in entries:
            story.extend([Paragraph(heading, styles["heading"]), Spacer(1, 5),
                          Paragraph(body, styles["body"]), Spacer(1, 18)])
    document.build(story, onFirstPage=footer, onLaterPages=footer)
