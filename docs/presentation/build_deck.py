# -*- coding: utf-8 -*-
"""Builds the Milestone 7 final presentation for Team CodeLab (Group 47).

Run:  python docs/presentation/build_deck.py
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(PROJ, '.build', 'pkgs'))

try:
    import pptx  # noqa: F401
except ImportError:  # pragma: no cover - environment hint
    raise SystemExit('python-pptx is required.\n  pip install python-pptx')

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn
from lxml import etree

ASSETS = os.path.join(HERE, 'assets')
OUT = os.path.join(HERE, 'Final_Presentation_Milestone7_TeamCodeLab.pptx')

# ---------------------------------------------------------------- tokens
INK, TEXT, MUTED = '0B1B33', '152033', '6B778C'
BORDER, CANVAS, WHITE = 'E4E9F2', 'F6F8FC', 'FFFFFF'
PRIMARY, P_SOFT = '4361EE', 'EEF1FE'
GREEN, G_SOFT = '2FB171', 'E7F6EF'
AMBER, A_SOFT = 'F0A33A', 'FDF3E7'
RED, R_SOFT = 'E35757', 'FDECEC'
LIGHT, MUT_L, P_LT = 'F2F5FC', 'A9B6D0', '8FA6FF'
DARK_ALT = '13264A'
FONT = 'Segoe UI'
TOTAL = 24
MARGIN = 0.62
CW = 12.09  # content width

# ---------------------------------------------------------------- utils


def C(h):
    return RGBColor.from_string(h)


def flat(shape):
    """Strip the theme shape style so no inherited shadow is rendered."""
    el = shape._element
    for st in el.findall(qn('p:style')):
        el.remove(st)
    shape.shadow.inherit = False


def shape(slide, x, y, w, h, fill=None, line=None, lw=0.9, radius=0.06,
          kind=MSO_SHAPE.ROUNDED_RECTANGLE, sh=False, dash=None):
    s = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    if kind == MSO_SHAPE.ROUNDED_RECTANGLE and radius is not None:
        try:
            s.adjustments[0] = radius
        except Exception:
            pass
    if fill:
        s.fill.solid()
        s.fill.fore_color.rgb = C(fill)
    else:
        s.fill.background()
    if line:
        s.line.color.rgb = C(line)
        s.line.width = Pt(lw)
        if dash:
            s.line.dash_style = dash
    else:
        s.line.fill.background()
    flat(s)
    s.text_frame.word_wrap = True
    return s


def style_run(r, size, bold, color, font=FONT, spc=None, italic=False):
    f = r.font
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    f.name = font
    f.color.rgb = C(color)
    if spc is not None:
        r._r.get_or_add_rPr().set('spc', str(int(spc * 100)))


def tbox(slide, x, y, w, h, anchor=MSO_ANCHOR.TOP):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    return tf


def text(slide, x, y, w, h, body, size=11, bold=False, color=TEXT, align=PP_ALIGN.LEFT,
         anchor=MSO_ANCHOR.TOP, spacing=1.05, font=FONT, spc=None, italic=False):
    tf = tbox(slide, x, y, w, h, anchor)
    lines = body.split('\n')
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        r = p.add_run()
        r.text = ln
        style_run(r, size, bold, color, font, spc, italic)
    return tf


def bullets(slide, x, y, w, h, items, size=11, color=TEXT, gap=7, spacing=1.16,
            mark='\u2022', mark_color=PRIMARY, indent=0.18, bold_lead=False):
    tf = tbox(slide, x, y, w, h)
    for i, it in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing = spacing
        p.space_after = Pt(gap)
        pPr = p._p.get_or_add_pPr()
        pPr.set('marL', str(int(indent * 914400)))
        pPr.set('indent', str(-int(indent * 914400)))
        r1 = p.add_run()
        r1.text = mark + '   '
        style_run(r1, size, True, mark_color)
        r2 = p.add_run()
        r2.text = it
        style_run(r2, size, False, color)
    return tf


def eyebrow_text(slide, x, y, w, s, color=PRIMARY, dark=False):
    return text(slide, x, y, w, 0.24, s.upper(), size=9.5, bold=True,
                color=color, spacing=1.0, spc=1.4)


def header(slide, eyebrow, title, speaker=None, seconds=None, dark=False, width=9.9):
    accent = P_LT if dark else PRIMARY
    shape(slide, MARGIN, 0.44, 0.05, 0.22, fill=accent, radius=None, kind=MSO_SHAPE.RECTANGLE)
    eyebrow_text(slide, MARGIN + 0.16, 0.42, width, eyebrow, accent, dark)
    text(slide, MARGIN, 0.70, width, 0.62, title, size=26, bold=True,
         color=WHITE if dark else TEXT, spacing=1.0)
    if speaker:
        label = speaker.upper()
        if seconds:
            label = label + '     ' + seconds
        text(slide, 10.0, 0.44, 2.71, 0.24, label, size=8.5, bold=True,
             color=MUT_L if dark else MUTED, align=PP_ALIGN.RIGHT, spc=1.1)
    shape(slide, MARGIN, 1.36, CW, 0.012, fill='22355C' if dark else BORDER,
          radius=None, kind=MSO_SHAPE.RECTANGLE)


def footer(slide, n, dark=False):
    rule = '22355C' if dark else BORDER
    fg = MUT_L if dark else MUTED
    shape(slide, MARGIN, 7.02, CW, 0.010, fill=rule, radius=None, kind=MSO_SHAPE.RECTANGLE)
    text(slide, MARGIN, 7.12, 8.0, 0.22,
         'Omega Engineers Service Station Management System   \u00b7   Team CodeLab (Group 47)',
         size=8, color=fg)
    text(slide, 10.6, 7.12, 2.11, 0.22, '%02d / %d' % (n, TOTAL), size=8, bold=True,
         color=fg, align=PP_ALIGN.RIGHT, spc=0.6)


def content_bg(slide):
    shape(slide, 0, 0, 13.333, 7.5, fill=CANVAS, radius=None, kind=MSO_SHAPE.RECTANGLE)


def dark_bg(slide):
    shape(slide, 0, 0, 13.333, 7.5, fill=INK, radius=None, kind=MSO_SHAPE.RECTANGLE)
    shape(slide, 8.4, -1.6, 6.4, 6.4, fill=DARK_ALT, radius=0.5, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
    shape(slide, 9.6, 3.2, 5.4, 5.4, fill='112343', radius=0.5, kind=MSO_SHAPE.ROUNDED_RECTANGLE)


def card(slide, x, y, w, h, title, body, accent=PRIMARY, fill=WHITE, tsize=12.5,
         bsize=9.8, sh=True, radius=0.05, tag=None):
    shape(slide, x, y, w, h, fill=fill, line=BORDER, radius=radius, sh=sh)
    shape(slide, x, y, w, 0.055, fill=accent, radius=0.03,
          kind=MSO_SHAPE.ROUNDED_RECTANGLE)
    ty = y + 0.26
    if tag:
        text(slide, x + 0.24, ty, w - 0.48, 0.2, tag.upper(), size=8, bold=True,
             color=accent, spc=1.2)
        ty += 0.22
    text(slide, x + 0.24, ty, w - 0.48, 0.3, title, size=tsize, bold=True, color=TEXT,
         spacing=1.0)
    if body:
        text(slide, x + 0.24, ty + 0.42, w - 0.48, h - (ty - y) - 0.58, body,
             size=bsize, color=MUTED, spacing=1.25)


def kpi(slide, x, y, w, h, value, label, accent=PRIMARY, note=None, vsize=26):
    shape(slide, x, y, w, h, fill=WHITE, line=BORDER, radius=0.05, sh=True)
    shape(slide, x, y, w, 0.05, fill=accent, radius=0.03, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
    text(slide, x + 0.2, y + 0.2, w - 0.4, 0.44, value, size=vsize, bold=True,
         color=TEXT, spacing=1.0)
    text(slide, x + 0.2, y + 0.2 + vsize / 72.0 + 0.06, w - 0.4, 0.34, label.upper(),
         size=8, bold=True, color=MUTED, spc=0.9)
    if note:
        text(slide, x + 0.2, y + h - 0.36, w - 0.4, 0.26, note, size=8.5, color=accent)


def chip(slide, x, y, w, h, label, fill=WHITE, fg=TEXT, border=BORDER, size=8.5, bold=True):
    shape(slide, x, y, w, h, fill=fill, line=border, radius=0.35)
    text(slide, x, y + (h - 0.2) / 2.0 - 0.01, w, 0.2, label, size=size, bold=bold,
         color=fg, align=PP_ALIGN.CENTER)


def picture(slide, name, x, y, w=None, h=None, border=BORDER, sh=True, pad=0):
    p = slide.shapes.add_picture(os.path.join(ASSETS, name), Inches(x), Inches(y),
                                 width=Inches(w) if w else None,
                                 height=Inches(h) if h else None)
    if border:
        p.line.color.rgb = C(border)
        p.line.width = Pt(0.75)
    flat(p)
    return p


def notes(slide, body):
    slide.notes_slide.notes_text_frame.text = body


# ================================================================ slides

def s01_title(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    dark_bg(s)
    eyebrow_text(s, 0.85, 0.92, 7.0, 'EER4189 · Software Design in Group · Milestone 7', P_LT)
    text(s, 0.85, 1.26, 6.3, 1.6, 'Service Station\nManagement System', size=40, bold=True,
         color=WHITE, spacing=1.04)
    shape(s, 0.85, 2.92, 0.85, 0.045, fill=PRIMARY, radius=None, kind=MSO_SHAPE.RECTANGLE)
    text(s, 0.85, 3.12, 6.2, 0.34, 'Omega Engineers Service Station — Niyamgamdora, Kothmale',
         size=13.5, color=P_LT)
    text(s, 0.85, 3.62, 6.2, 0.3, 'Final Presentation & Project Demonstration · 08 December 2026',
         size=11, color=MUT_L)
    text(s, 0.85, 4.42, 6.3, 0.24, 'TEAM CODELAB · GROUP 47', size=9, bold=True, color=MUT_L, spc=1.4)
    names = [
        ('H.M.P.S.D.W. Herath', '724701588'),
        ('W.M.P.R. Weerasinghe', '624692044'),
        ('H.M.M.P. Herath', '124700622'),
        ('H.K. Bhagya', '224692505'),
    ]
    for i, (nm, reg) in enumerate(names):
        col = i % 2
        row = i // 2
        x = 0.85 + col * 3.05
        y = 4.72 + row * 0.44
        text(s, x, y, 2.0, 0.22, nm, size=9.5, bold=True, color=LIGHT)
        text(s, x + 2.0, y, 1.05, 0.22, reg, size=9, color=MUT_L)
    text(s, 0.85, 6.32, 6.4, 0.24,
         'Client: Mr. H.K.C. Karunathilaka  ·  Supervisor: Ms. Kelani Bandara',
         size=8.5, color=MUT_L)
    picture(s, 'shot_dashboard.png', 7.32, 1.42, w=5.3, border='25406E', sh=True)
    for i, (lab, val) in enumerate([('Runtime', '100% offline'), ('IPC channels', '84'), ('Local tables', '19')]):
        x = 7.32 + i * 1.78
        shape(s, x, 4.98, 1.66, 0.72, fill='13264A', line='25406E', radius=0.12)
        text(s, x + 0.16, 5.08, 1.36, 0.22, val, size=12, bold=True, color=WHITE)
        text(s, x + 0.16, 5.34, 1.36, 0.2, lab.upper(), size=7, bold=True, color=P_LT, spc=0.8)
    text(s, 7.32, 6.02, 5.3, 0.24, 'Live build · Windows desktop · no internet required',
         size=8.5, color=MUT_L)
    notes(s, 'Open with: this is the finished system, not a prototype. 10 minutes of walk-through, '
             '5 minutes live in the app, 5 minutes for questions. Everyone on the team speaks.')


def s02_session(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '01 · Session plan', 'Twenty minutes, four presenters', 'Pathum', '0:00 – 0:40')
    blocks = [
        ('10:00', 'Project presentation', 'Slides 1–18 · context, design, engineering, evidence', PRIMARY, P_SOFT),
        ('05:00', 'Live demonstration', 'The real app, offline, six steps end to end', GREEN, G_SOFT),
        ('05:00', 'Questions & answers', 'Every member answers on their own module', AMBER, A_SOFT),
    ]
    for i, (t, lab, sub, col, soft) in enumerate(blocks):
        x = MARGIN + i * 4.09
        shape(s, x, 1.6, 3.85, 1.16, fill=WHITE, line=BORDER, radius=0.07, sh=True)
        shape(s, x, 1.6, 0.05, 1.16, fill=col, radius=0.04, kind=MSO_SHAPE.RECTANGLE)
        text(s, x + 0.26, 1.74, 1.3, 0.4, t, size=20, bold=True, color=col)
        text(s, x + 1.62, 1.78, 2.1, 0.26, lab.upper(), size=8.5, bold=True, color=TEXT, spc=0.9)
        text(s, x + 1.62, 2.06, 2.1, 0.5, sub, size=8.5, color=MUTED, spacing=1.2)
    people = [
        ('WW', 'Pathum', 'System Architect & Tech Lead', 'Slides 1–2, 6–7, 15–16', '0:00 · 2:20 · 7:40',
         'Demo: reports and backup', PRIMARY),
        ('PD', 'Prabodha', 'Business Analyst & Requirements Lead', 'Slides 3–5, 17', '0:40 · 8:40',
         'Demo: customer and booking', '7C5CFC'),
        ('HH', 'Madara', 'Project Coordinator & Client Liaison', 'Slides 8–9, 14, 18', '3:40 · 7:05 · 9:15',
         'Demo: sign-in and permissions', GREEN),
        ('BH', 'Bhagya', 'UI/UX & Documentation Specialist', 'Slides 10–13', '4:45',
         'Demo: parts, invoice, printing', AMBER),
    ]
    for i, (ini, nm, role, sl, tm, demo, col) in enumerate(people):
        x = MARGIN + i * 3.06
        shape(s, x, 3.02, 2.88, 2.62, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, x + 0.22, 3.2, 0.46, 0.46, fill=col, radius=0.5, kind=MSO_SHAPE.OVAL)
        text(s, x + 0.22, 3.3, 0.46, 0.24, ini, size=9.5, bold=True, color=WHITE,
             align=PP_ALIGN.CENTER)
        text(s, x + 0.78, 3.24, 1.95, 0.26, nm, size=12.5, bold=True, color=TEXT)
        text(s, x + 0.78, 3.5, 1.95, 0.36, role, size=8, color=MUTED, spacing=1.15)
        shape(s, x + 0.22, 4.02, 2.44, 0.008, fill=BORDER, radius=None, kind=MSO_SHAPE.RECTANGLE)
        text(s, x + 0.22, 4.14, 2.44, 0.2, 'PRESENTS', size=7.5, bold=True, color=MUTED, spc=1.0)
        text(s, x + 0.22, 4.34, 2.44, 0.24, sl, size=9, bold=True, color=TEXT)
        text(s, x + 0.22, 4.6, 2.44, 0.2, 'FROM', size=7.5, bold=True, color=MUTED, spc=1.0)
        text(s, x + 0.22, 4.80, 2.44, 0.24, tm, size=9, bold=True, color=col)
        text(s, x + 0.22, 5.14, 2.46, 0.3, demo, size=8, bold=True, color=MUTED)
    shape(s, MARGIN, 5.92, CW, 0.86, fill=P_SOFT, line='D3DBFB', radius=0.08)
    text(s, MARGIN + 0.26, 6.06, 4.4, 0.26, 'INDIVIDUAL PARTICIPATION', size=8.5, bold=True,
         color=PRIMARY, spc=1.2)
    text(s, MARGIN + 0.26, 6.3, 11.4, 0.34,
         'All four members present and demonstrate. Each answers panel questions on the module they built — '
         'the score is individual, not only team-level.', size=9.5, color=TEXT)
    footer(s, 2)
    notes(s, 'Set the contract for the next 20 minutes: 10 minutes of slides, 5 minutes in the application, '
             '5 minutes of questions. Names on the left tell the panel who is about to speak.')


def s03_problem(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '02 · Problem understanding', 'The counter runs on paper — and it shows',
           'Prabodha', '0:40 – 1:20')
    cards = [
        ('01', 'Paper job cards', 'Handwritten cards are soiled, lost or left incomplete during multi-day repairs. '
                                  'The service history of the vehicle disappears with them.',
         'No history when the vehicle returns', RED, R_SOFT),
        ('02', 'No mechanic tracking', 'Work is allocated verbally. Nobody knows who is free, how far a job has '
                                       'progressed, or why a bay is idle.',
         'Bays idle, promises missed', AMBER, A_SOFT),
        ('03', 'Manual stock', 'Parts leave the shelf without being deducted. Shortages surface only at the '
                               'counter, after the vehicle is already on the ramp.',
         'Parts bought twice, lost once', 'D9822B', A_SOFT),
        ('04', 'Billing by hand', 'Labour and parts are added on paper. Arithmetic slips cost money, and the '
                                  'customer waits at checkout.',
         'Wrong totals, slow checkout', PRIMARY, P_SOFT),
    ]
    for i, (num, title, body, pain, col, soft) in enumerate(cards):
        x = MARGIN + i * 3.06
        shape(s, x, 1.6, 2.88, 2.72, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, x + 0.22, 1.78, 0.4, 0.4, fill=soft, line=None, radius=0.5, kind=MSO_SHAPE.OVAL)
        text(s, x + 0.22, 1.86, 0.4, 0.24, num, size=8.5, bold=True, color=col, align=PP_ALIGN.CENTER)
        text(s, x + 0.22, 2.32, 2.44, 0.3, title, size=12.5, bold=True, color=TEXT)
        text(s, x + 0.22, 2.66, 2.44, 1.3, body, size=9, color=MUTED, spacing=1.3)
        shape(s, x + 0.22, 3.66, 2.44, 0.008, fill=BORDER, radius=None, kind=MSO_SHAPE.RECTANGLE)
        text(s, x + 0.22, 3.78, 2.44, 0.4, pain, size=8.5, bold=True, color=col, spacing=1.15)
    shape(s, MARGIN, 4.56, 7.55, 1.72, fill=INK, line=None, radius=0.07, sh=True)
    text(s, MARGIN + 0.3, 4.74, 6.9, 0.9,
         '"Every job touches three things — a paper card, a stock book and a calculator.\nNone of them agree with each other."',
         size=12.5, color=WHITE, spacing=1.35, italic=True)
    text(s, MARGIN + 0.3, 5.72, 6.9, 0.24, 'SUMMARY OF SIX CLIENT CONSULTATIONS, JUNE – AUGUST 2026',
         size=7.5, bold=True, color=MUT_L, spc=1.0)
    shape(s, 8.36, 4.56, 4.35, 1.72, fill=WHITE, line=BORDER, radius=0.07, sh=True)
    text(s, 8.58, 4.72, 3.9, 0.2, 'THE SITE, IN NUMBERS', size=7.5, bold=True, color=MUTED, spc=1.0)
    rows = [('1', 'workshop counter'), ('2', 'service bays'), ('Unreliable', 'internet in Kothmale')]
    for i, (v, l) in enumerate(rows):
        y = 4.98 + i * 0.42
        text(s, 8.58, y, 1.55, 0.24, v, size=12, bold=True, color=PRIMARY)
        text(s, 10.18, y + 0.04, 2.3, 0.24, l, size=8.5, color=MUTED)
        if i < 2:
            shape(s, 8.58, y + 0.36, 3.9, 0.008, fill=BORDER, radius=None, kind=MSO_SHAPE.RECTANGLE)
    footer(s, 3)
    notes(s, 'These are not assumptions: they came from the client analysis and six consultations. '
             'Point out that every problem is a data problem, and every data problem is fixable locally.')


def s04_objectives(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '03 · Objectives & scope', 'One objective, six measurable commitments',
           'Prabodha', '1:20 – 1:50')
    shape(s, MARGIN, 1.58, CW, 1.02, fill=P_SOFT, line='D3DBFB', radius=0.07)
    shape(s, MARGIN, 1.58, 0.05, 1.02, fill=PRIMARY, radius=None, kind=MSO_SHAPE.RECTANGLE)
    text(s, MARGIN + 0.3, 1.72, 1.3, 0.22, 'MAIN OBJECTIVE', size=8.5, bold=True, color=PRIMARY, spc=1.2)
    text(s, MARGIN + 0.3, 1.96, 11.2, 0.5,
         'Deliver one offline desktop system that runs Omega Engineers’ daily operations — '
         'intake to invoice — under role-based access control.',
         size=13, bold=True, color=TEXT, spacing=1.15)
    obj = [
        ('Digitise the job card', 'Customer and vehicle intake, booking, repair tasks and closure in one record.'),
        ('Delegate safely', 'Owner keeps control; supervisor and staff act only within their permissions.'),
        ('Track the workshop', 'Assign mechanics, update repair status, see workload at a glance.'),
        ('Control stock', 'Batch costing, automatic deduction on issue, low-stock alerts before work stops.'),
        ('Bill accurately', 'Labour, parts, discounts and split payments calculated by the system, not by hand.'),
        ('Report and protect', 'Daily profit and COGS reports, exports, and a local database backup.'),
    ]
    for i, (t, b) in enumerate(obj):
        col = i % 3
        row = i // 3
        x = MARGIN + col * 4.09
        y = 2.84 + row * 1.42
        shape(s, x, y, 3.85, 1.26, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        text(s, x + 0.24, y + 0.18, 0.5, 0.24, '0%d' % (i + 1), size=9, bold=True, color=PRIMARY)
        text(s, x + 0.72, y + 0.16, 2.9, 0.26, t, size=11.5, bold=True, color=TEXT)
        text(s, x + 0.72, y + 0.46, 2.92, 0.66, b, size=8.5, color=MUTED, spacing=1.25)
    shape(s, MARGIN, 5.9, CW, 0.9, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.26, 6.04, 1.9, 0.22, 'DELIBERATELY OUT', size=8.5, bold=True, color=RED, spc=1.2)
    text(s, MARGIN + 0.26, 6.28, 11.5, 0.3,
         'Cloud hosting  ·  mobile or web access  ·  multi-branch sync  ·  SMS / e-mail  ·  barcode scanning  ·  payroll and tax',
         size=9.5, color=MUTED)
    footer(s, 4)
    notes(s, 'Tie each commitment to a module and a test result later in the deck. '
             'Being explicit about what we did not build protects us during questions.')


def s05_why(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '04 · Solution choice', 'Why a custom offline build, not a subscription',
           'Prabodha', '1:50 – 2:20')
    cols = [(MARGIN, 2.15), (MARGIN + 2.2, 2.35), (MARGIN + 4.62, 7.47)]
    heads = ['SYSTEM', 'MODEL', 'WHY IT DOES NOT FIT THIS STATION']
    for (x, w), h in zip(cols, heads):
        text(s, x, 1.6, w, 0.22, h, size=8, bold=True, color=MUTED, spc=1.2)
    rows = [
        ('Shopmonkey', 'Cloud SaaS · web / mobile', 'Needs a constant connection and an expensive monthly subscription; feature depth far beyond one workshop.', RED, R_SOFT),
        ('Tekmetric', 'Cloud web application', 'Cannot operate during Kothmale outages; per-vehicle pricing does not suit a rural counter.', AMBER, A_SOFT),
        ('AutoFluent', 'Hybrid client–server', 'Server configuration and licensing designed for multi-branch chains, not a single bay set.', AMBER, A_SOFT),
        ('Omega SSMS', 'Offline standalone desktop', 'One-time install, data stays on the workstation, works with the internet unplugged, fits the observed workflow.', GREEN, G_SOFT),
    ]
    for i, (nm, model, why, col, soft) in enumerate(rows):
        y = 1.9 + i * 0.98
        ours = i == 3
        shape(s, MARGIN, y, CW, 0.88, fill=soft if ours else WHITE,
              line=col if ours else BORDER, radius=0.05, sh=not ours, lw=1.2 if ours else 0.9)
        text(s, MARGIN + 0.24, y + (0.16 if ours else 0.26), 1.95, 0.26, nm, size=11.5, bold=True, color=TEXT)
        if ours:
            text(s, MARGIN + 0.24, y + 0.46, 1.95, 0.22, 'OUR SOLUTION', size=7.5, bold=True,
                 color=GREEN, spc=1.0)
        text(s, MARGIN + 2.2, y + 0.3, 2.35, 0.3, model, size=9, bold=True, color=col if ours else MUTED)
        text(s, MARGIN + 4.62, y + (0.2 if ours else 0.3), 7.35, 0.5, why, size=9,
             color=TEXT if ours else MUTED, spacing=1.22)
    shape(s, MARGIN, 5.94, CW, 0.86, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.26, 6.08, 2.4, 0.22, 'THE DECISION', size=8.5, bold=True, color=PRIMARY, spc=1.2)
    text(s, MARGIN + 0.26, 6.32, 11.4, 0.3,
         'Build for the counter we observed, ship it as a Windows installer, and keep every record on the station’s own disk.',
         size=9.5, color=TEXT)
    footer(s, 5)
    notes(s, 'The comparison is not about product quality — those systems are good, they are simply wrong for a '
             'single rural counter. The last row is our answer, and the rest of the deck proves it.')


def s06_modules(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '05 · Delivered scope', 'Five modules, one continuous workflow', 'Pathum', '2:20 – 2:55')
    mods = [
        ('01', 'User management', ['PBKDF2 login & lockout', 'Role and action permissions', 'Audit trail'], 'US-UM-01…06', PRIMARY),
        ('02', 'Job cards', ['Customer & vehicle records', 'Bookings without clashes', 'Mechanic assignment'], 'US-JC-01…07', '7C5CFC'),
        ('03', 'Inventory', ['Batch and FIFO costing', 'Auto deduction on issue', 'Danger list & GRN'], 'US-INV-01…05', '0EA5A5'),
        ('04', 'Billing', ['Auto invoice on closure', 'Partial & split payments', 'A4, POS, sticker print'], 'US-BILL-01…04', GREEN),
        ('05', 'Reports', ['Profit and FIFO COGS', 'CSV / PDF export', 'Local backup & restore'], 'US-REP-01…03', AMBER),
    ]
    for i, (num, nm, items, keys, col) in enumerate(mods):
        x = MARGIN + i * 2.47
        shape(s, x, 1.6, 2.24, 3.05, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, x, 1.6, 2.24, 0.05, fill=col, radius=0.03, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        text(s, x + 0.2, 1.78, 0.5, 0.24, num, size=9.5, bold=True, color=col)
        text(s, x + 0.2, 2.02, 1.9, 0.5, nm, size=11.5, bold=True, color=TEXT, spacing=1.05)
        for j, it in enumerate(items):
            yy = 2.56 + j * 0.46
            shape(s, x + 0.2, yy + 0.08, 0.09, 0.09, fill=col, radius=0.5, kind=MSO_SHAPE.OVAL)
            text(s, x + 0.38, yy, 1.72, 0.42, it, size=8, color=MUTED, spacing=1.15)
        text(s, x + 0.2, 4.24, 1.9, 0.22, keys, size=7.5, bold=True, color=MUTED, spc=0.6)
        if i < 4:
            text(s, x + 2.2, 2.98, 0.24, 0.3, '›', size=16, bold=True, color='B9C4DA')
    strip = [('25', 'user stories'), ('12', 'non-functional requirements'), ('130', 'QA test cases'),
             ('8', 'automated test suites')]
    for i, (v, l) in enumerate(strip):
        x = MARGIN + i * 3.06
        shape(s, x, 4.9, 2.88, 0.72, fill=P_SOFT if i % 2 == 0 else WHITE, line='D3DBFB', radius=0.08)
        text(s, x + 0.2, 5.0, 0.8, 0.3, v, size=16, bold=True, color=PRIMARY)
        text(s, x + 1.05, 5.08, 1.72, 0.4, l, size=8.5, color=TEXT, spacing=1.1)
    text(s, MARGIN, 5.86, CW, 0.26,
         'Each module was specified as user stories with acceptance criteria, traced through JIRA and verified by test cases.',
         size=9, color=MUTED, italic=True)
    text(s, MARGIN, 6.18, CW, 0.26,
         'Non-functional targets: under 3 s for common actions, 100% offline, Windows 10/11, 1366×768 and above.',
         size=9, color=MUTED, italic=True)
    footer(s, 6)
    notes(s, 'Follow the arrow: a booking becomes a job card, the job consumes stock, closing it raises an invoice, '
             'and the invoice feeds the reports. Nothing is entered twice.')


def s07_arch(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '06 · Technical design', 'Four layers, no cloud, no server', 'Pathum', '2:55 – 3:40')
    layers = [
        (1.58, 1.06, 'RENDERER  ·  React 18 + Vite', '15 role-aware screens — dashboard, job cards, inventory, billing, reports', P_SOFT, PRIMARY, TEXT),
        (2.86, 0.78, 'PRELOAD BRIDGE  ·  contextBridge', 'One whitelisted “omega” API — the UI never touches the filesystem or Node', WHITE, BORDER, TEXT),
        (3.86, 1.62, 'MAIN PROCESS  ·  Node.js + Electron IPC', None, WHITE, BORDER, TEXT),
        (5.7, 1.02, 'DATA & HARDWARE  ·  SQLite (better-sqlite3)', None, P_SOFT, PRIMARY, TEXT),
    ]
    for y, h, t, sub, fill, ln, tc in layers:
        shape(s, MARGIN, y, 7.72, h, fill=fill, line=ln, radius=0.05, sh=True)
        text(s, MARGIN + 0.24, y + 0.14, 7.2, 0.24, t, size=9.5, bold=True, color=PRIMARY, spc=0.8)
        if sub:
            text(s, MARGIN + 0.24, y + 0.44, 7.2, h - 0.52, sub, size=8.5, color=MUTED, spacing=1.2)
    chips = ['auth', 'jobs', 'appointments', 'inventory', 'invoices', 'reports', 'settings']
    text(s, MARGIN + 0.24, 4.2, 6.4, 0.2, '12 IPC modules · 13 domain services · 84 IPC channels',
         size=7.5, bold=True, color=MUTED, spc=0.6)
    for i, c in enumerate(chips):
        x = MARGIN + 0.24 + (i % 4) * 1.84
        y = 4.46 + (i // 4) * 0.46
        chip(s, x, y, 1.7, 0.38, c, fill=WHITE, fg=TEXT, border='D3DBFB', size=8)
    dchips = ['WAL mode', 'foreign keys', 'local .bak backup', 'A4 + 80 mm print']
    for i, c in enumerate(dchips):
        chip(s, MARGIN + 0.24 + i * 1.9, 6.06, 1.78, 0.38, c, fill=WHITE, fg=TEXT, border='BFD0F7', size=7.5)
    for x, y in [(4.0, 2.64), (4.0, 3.64), (4.0, 5.48)]:
        text(s, x, y, 0.4, 0.24, '↓', size=13, bold=True, color=PRIMARY, align=PP_ALIGN.CENTER)
    text(s, 8.55, 1.58, 4.15, 0.22, 'SYSTEM AT A GLANCE', size=8, bold=True, color=MUTED, spc=1.2)
    stats = [('100%', 'offline runtime', 'no network call at any point', GREEN),
             ('84', 'IPC channels', 'each one role-guarded', PRIMARY),
             ('19', 'SQLite tables', 'constraints plus audit log', '7C5CFC'),
             ('20,551', 'lines of code', '147 tracked files in the repo', AMBER)]
    for i, (v, l, n, col) in enumerate(stats):
        y = 1.86 + i * 1.0
        shape(s, 8.55, y, 4.15, 0.88, fill=WHITE, line=BORDER, radius=0.07, sh=True)
        shape(s, 8.55, y, 0.05, 0.88, fill=col, radius=None, kind=MSO_SHAPE.RECTANGLE)
        text(s, 8.74, y + 0.14, 1.5, 0.38, v, size=15, bold=True, color=TEXT)
        text(s, 10.2, y + 0.16, 2.4, 0.22, l.upper(), size=8, bold=True, color=TEXT, spc=0.8)
        text(s, 10.2, y + 0.42, 2.4, 0.22, n, size=8, color=MUTED)
    shape(s, 8.55, 5.94, 4.15, 0.78, fill=INK, line=None, radius=0.07)
    text(s, 8.75, 6.08, 3.75, 0.5,
         'Every screen, print and report works with the network cable unplugged.',
         size=9, color=LIGHT, spacing=1.2)
    footer(s, 7)
    notes(s, 'Emphasise the security boundary: the renderer is sandboxed, and the only way to reach the database is '
             'through the 84 role-checked IPC channels. That is the answer if the panel asks about input validation.')



def s08_security(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '07 · Security & governance', 'The system refuses what the operator should not do',
           'Madara', '3:40 – 4:20')
    facts = [
        ('Credentials', 'PBKDF2-HMAC-SHA256 with a per-user salt. No password is stored or logged in plain text.'),
        ('Authorisation', 'Role and session verified inside every IPC handler — hiding a button is never the only guard.'),
        ('Lifecycle', 'First-login password reset, lockout after repeated failures, deactivation instead of deletion.'),
        ('Accountability', 'Customers, invoices, payments, stock and settings changes are written to the audit log.'),
    ]
    for i, (t, b) in enumerate(facts):
        y = 1.6 + i * 1.03
        shape(s, MARGIN, y, 5.28, 0.92, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, MARGIN + 0.2, y + 0.2, 0.34, 0.34, fill=P_SOFT, radius=0.5, kind=MSO_SHAPE.OVAL)
        text(s, MARGIN + 0.2, y + 0.27, 0.34, 0.2, str(i + 1), size=8, bold=True,
             color=PRIMARY, align=PP_ALIGN.CENTER)
        text(s, MARGIN + 0.68, y + 0.14, 4.4, 0.22, t.upper(), size=8, bold=True, color=PRIMARY, spc=1.1)
        text(s, MARGIN + 0.68, y + 0.38, 4.42, 0.5, b, size=8.5, color=MUTED, spacing=1.22)
    shape(s, 6.3, 1.6, 6.41, 3.62, fill=WHITE, line=BORDER, radius=0.06, sh=True)
    text(s, 6.56, 1.74, 4.0, 0.22, 'ROLE ACCESS MATRIX', size=8, bold=True, color=MUTED, spc=1.2)
    roles = ['OWNER', 'SUPERVISOR', 'ADVISOR', 'INV / BILL']
    x0 = 8.42
    for i, r in enumerate(roles):
        text(s, x0 + i * 1.0, 2.02, 0.98, 0.22, r, size=6.8, bold=True, color=MUTED,
             align=PP_ALIGN.CENTER, spc=0.5)
    modules = [
        ('Dashboard & Today', [1, 1, 1, 1]),
        ('Job Cards & Repairs', [1, 1, 1, 0]),
        ('Inventory & Suppliers', [1, 1, 0, 1]),
        ('Billing & Payments', [1, 1, 0, 1]),
        ('Reports', [1, 1, 0, 0]),
        ('Settings & Users', [1, 0, 0, 0]),
    ]
    for i, (m, allowed) in enumerate(modules):
        y = 2.32 + i * 0.44
        if i % 2 == 0:
            shape(s, 6.46, y - 0.04, 6.09, 0.4, fill=CANVAS, radius=0.12, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        text(s, 6.56, y + 0.04, 1.8, 0.24, m, size=8.5, color=TEXT)
        for j, ok in enumerate(allowed):
            text(s, x0 + j * 1.0, y + 0.02, 0.98, 0.26, '●' if ok else '–', size=9,
                 bold=bool(ok), color=PRIMARY if ok else 'C3CCDD', align=PP_ALIGN.CENTER)
    text(s, 6.56, 5.02, 6.0, 0.2, 'Action-level checks run on top of module access (create, void, refund, delete).',
         size=7.5, color=MUTED, italic=True)
    shape(s, MARGIN, 5.72, 5.28, 0.86, fill=INK, line=None, radius=0.06)
    text(s, MARGIN + 0.24, 5.84, 4.9, 0.22, 'IN THE DEMO', size=7.5, bold=True, color=P_LT, spc=1.0)
    text(s, MARGIN + 0.24, 6.08, 4.85, 0.4,
         'We sign in as billing staff and watch an owner-only action be refused.',
         size=8.5, color=LIGHT, spacing=1.2)
    shape(s, 6.3, 5.42, 6.41, 1.16, fill=INK, line=None, radius=0.06)
    text(s, 6.52, 5.56, 5.9, 0.22, 'TESTED, NOT ASSUMED', size=7.5, bold=True, color=P_LT, spc=1.1)
    text(s, 6.52, 5.8, 5.95, 0.66,
         'Dedicated suites cover role permissions, first-login reset, lockout, deactivation and admin-only settings — '
         'plus IPC guard checks on every protected channel.', size=8.5, color=LIGHT, spacing=1.25)
    footer(s, 8)
    notes(s, 'The strongest point here: permissions are enforced in the main process, so a tampered renderer still '
             'cannot call an action it is not allowed to perform. Say that sentence slowly.')


def s09_design(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '08 · Design documentation', 'From requirements to a working schema',
           'Madara', '4:20 – 4:45')
    figs = [('fig_usecase.png', 'Use case model', 'Actor–goal coverage for all five modules, with pre- and post-conditions.'),
            ('fig_erd.png', 'Entity relationship', '19 tables, normalised, with explicit cardinalities and foreign keys.'),
            ('fig_class.png', 'UML class model', 'Services, entities and the responsibilities behind each operation.')]
    for i, (f, t, b) in enumerate(figs):
        x = MARGIN + i * 4.09
        shape(s, x, 1.58, 3.85, 3.28, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        text(s, x + 0.22, 1.7, 3.4, 0.22, 'FIGURE 0%d' % (i + 1), size=7.5, bold=True, color=MUTED, spc=1.0)
        text(s, x + 0.22, 1.9, 3.4, 0.24, t, size=11, bold=True, color=TEXT)
        picture(s, f, x + 0.22, 2.22, h=2.0, sh=False)
        text(s, x + 0.22, 4.3, 3.42, 0.5, b, size=8, color=MUTED, spacing=1.2)
    shape(s, MARGIN, 5.06, 5.9, 1.5, fill=P_SOFT, line='D3DBFB', radius=0.07)
    text(s, MARGIN + 0.24, 5.2, 5.4, 0.22, 'SIX DESIGN DELIVERABLES', size=8, bold=True, color=PRIMARY, spc=1.1)
    text(s, MARGIN + 0.24, 5.44, 5.4, 0.6,
         'Context diagram · use case diagram · activity diagram per workflow · entity relationship diagram · '
         'class diagram · system architecture. All produced before implementation and revised by the client.',
         size=8.5, color=TEXT, spacing=1.25)
    text(s, MARGIN + 0.24, 6.14, 5.4, 0.26,
         'All six were baselined at Milestone 3 and signed off by the client.', size=8, bold=True, color=PRIMARY)
    shape(s, 6.82, 5.06, 5.89, 1.5, fill=WHITE, line=BORDER, radius=0.07)
    text(s, 7.06, 5.2, 5.4, 0.22, 'WHY IT MATTERS NOW', size=8, bold=True, color=GREEN, spc=1.1)
    text(s, 7.06, 5.44, 5.4, 0.6,
         'The schema in the running system still matches the submitted ERD — no silent refactor — and every screen '
         'maps to a documented use case.',
         size=8.5, color=TEXT, spacing=1.25)
    text(s, 7.06, 6.14, 5.4, 0.26,
         'The 130 QA cases were derived from those use cases, not invented.', size=8, bold=True, color=GREEN)
    footer(s, 9)
    notes(s, 'If asked which diagram matters most: the ERD. The FIFO batches, invoices and payments in the final '
             'build follow the submitted model without structural change.')


def s10_fifo(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '09 · Engineering highlight', 'Stock is costed by batch, not by guesswork',
           'Bhagya', '4:45 – 5:30')
    bullets(s, MARGIN, 1.62, 5.9, 2.4, [
        'Every delivery is received as a dated purchase batch with its own unit cost (GRN).',
        'Issuing a part to a job card consumes the oldest batch first — true FIFO costing.',
        'The whole issue runs in one SQLite transaction: insufficient stock rolls back cleanly.',
        'The danger list compares live quantity with the reorder level and sizes the next order.',
    ], size=9.5, gap=10)
    flow = [('Delivery + GRN', PRIMARY), ('Batch + unit cost', '7C5CFC'), ('Oldest issued first', GREEN)]
    for i, (lab, col) in enumerate(flow):
        x = MARGIN + i * 2.02
        chip(s, x, 3.6, 1.78, 0.44, lab, fill=WHITE, fg=col, border='D3DBFB', size=8)
        if i < 2:
            text(s, x + 1.8, 3.66, 0.2, 0.3, '→', size=10, bold=True, color='B9C4DA')
    shape(s, MARGIN, 4.4, 5.9, 1.0, fill=INK, line=None, radius=0.07)
    text(s, MARGIN + 0.26, 4.54, 5.3, 0.22, 'COST OF GOODS SOLD, PER INVOICE', size=7.5, bold=True, color=P_LT, spc=1.1)
    text(s, MARGIN + 0.26, 4.78, 5.3, 0.5,
         'COGS = Σ (quantity taken × unit cost of the batch actually consumed)',
         size=9.5, color=WHITE, spacing=1.15)
    chips = [('Atomic rollback', GREEN, G_SOFT), ('FIFO profit accuracy', PRIMARY, P_SOFT), ('Velocity pricing', AMBER, A_SOFT)]
    for i, (t, col, soft) in enumerate(chips):
        chip(s, MARGIN + i * 1.98, 5.56, 1.9, 0.42, t, fill=soft, fg=col, border=soft, size=8)
    text(s, MARGIN, 6.16, 5.95, 0.6,
         'Result: the profit shown on the daily report is the profit the station actually earned, even when the same '
         'part arrived at three different prices.', size=8.5, color=MUTED, spacing=1.25, italic=True)
    shape(s, 6.74, 1.58, 5.97, 3.42, fill=WHITE, line=BORDER, radius=0.06, sh=True)
    text(s, 6.98, 1.7, 5.4, 0.22, 'OIL FILTER  ·  FC-102  ·  BATCH LEDGER', size=8, bold=True, color=MUTED, spc=0.8)
    batches = [('B-001', '12 Aug 2026', '8 units', 'LKR 1,650', 0.55, 'issued to JC-2026-004'),
               ('B-002', '22 Aug 2026', '4 units', 'LKR 1,780', 1.0, 'next in queue'),
               ('B-003', '04 Dec 2026', '6 units', 'LKR 1,820', 1.0, 'newest delivery')]
    for i, (b, d, q, cost, frac, note) in enumerate(batches):
        y = 2.0 + i * 0.94
        text(s, 6.98, y, 0.8, 0.22, b, size=9, bold=True, color=TEXT)
        text(s, 7.76, y, 1.5, 0.22, d, size=8, color=MUTED)
        text(s, 9.28, y, 0.9, 0.22, q, size=8.5, bold=True, color=TEXT)
        text(s, 10.2, y, 1.2, 0.22, cost, size=8.5, color=TEXT)
        shape(s, 6.98, y + 0.3, 4.3, 0.12, fill='EDF1F8', radius=0.5, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        if frac > 0:
            shape(s, 6.98, y + 0.3, 4.3 * frac, 0.12,
                  fill=GREEN if frac < 1 else PRIMARY, radius=0.5, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        text(s, 11.42, y + 0.24, 1.1, 0.22, note, size=7, color=MUTED, align=PP_ALIGN.RIGHT)
    shape(s, 6.98, 4.62, 5.5, 0.0, fill=BORDER, radius=None, kind=MSO_SHAPE.RECTANGLE)
    text(s, 6.98, 4.62, 5.4, 0.24, 'ISSUE 6 UNITS → 6 × LKR 1,650 from B-001 → COGS LKR 9,900',
         size=8.5, bold=True, color=PRIMARY)
    text(s, 6.98, 4.86, 5.3, 0.2, 'B-001 falls to 2 units and stays first in the queue for the next job.',
         size=7.5, color=MUTED, italic=True)
    footer(s, 10)
    notes(s, 'This is the technical highlight the client felt most: before, the cost of a part was whatever the last '
             'person remembered. Now it is the batch the system actually consumed.')


def s11_billing(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '10 · Engineering highlight', 'Closing a job card produces a bill you can trust',
           'Bhagya', '5:30 – 6:15')
    bullets(s, MARGIN, 1.62, 5.5, 2.5, [
        'Closure generates the invoice: labour tasks, parts at real batch cost, discount and running total.',
        'Partial and split-tender payments (cash / card) with balance, due date and an outstanding list.',
        'Guards: no overpayment, no payment against a voided invoice, no editing a job once invoiced.',
        'One invoice prints three ways — A4 service invoice, 80 mm POS receipt, windshield reminder sticker.',
    ], size=9.3, gap=9)
    prints = [('A4', 'service invoice', PRIMARY, P_SOFT),
              ('80 mm', 'POS receipt', GREEN, G_SOFT),
              ('Sticker', 'next service', AMBER, A_SOFT)]
    for i, (a, b, col, soft) in enumerate(prints):
        y = 4.28 + i * 0.56
        shape(s, MARGIN, y, 5.5, 0.48, fill=WHITE, line=BORDER, radius=0.1)
        text(s, MARGIN + 0.2, y + 0.12, 1.1, 0.24, a, size=9, bold=True, color=col)
        text(s, MARGIN + 1.35, y + 0.13, 3.9, 0.24, b, size=8.5, color=MUTED)
        text(s, MARGIN + 5.2, y + 0.13, 0.2, 0.24, '›', size=9, bold=True, color='B9C4DA')
    text(s, MARGIN, 6.02, 5.5, 0.66,
         'Payments update the invoice balance immediately, so the receivables total on the dashboard is always current.',
         size=8.5, color=MUTED, spacing=1.25, italic=True)
    picture(s, 'shot_billing.png', 6.5, 1.58, w=6.21, sh=True)
    text(s, 6.5, 5.5, 6.21, 0.24, 'Billing workspace — outstanding receivables, ageing and per-invoice actions',
         size=7.5, color=MUTED, align=PP_ALIGN.CENTER)
    shape(s, 6.5, 5.84, 3.0, 0.94, fill=WHITE, line=BORDER, radius=0.07)
    text(s, 6.68, 5.96, 2.68, 0.2, 'PARTIAL PAYMENT', size=7, bold=True, color=PRIMARY, spc=0.8)
    text(s, 6.68, 6.16, 2.68, 0.52,
         'Rs. 37,500 billed · Rs. 10,000 paid · Rs. 27,500 due', size=8.5, color=TEXT, spacing=1.15)
    shape(s, 9.71, 5.84, 3.0, 0.94, fill=WHITE, line=BORDER, radius=0.07)
    text(s, 9.89, 5.96, 2.68, 0.2, 'VOID GUARD', size=7, bold=True, color=RED, spc=0.8)
    text(s, 9.89, 6.16, 2.68, 0.52,
         'A voided invoice rejects any further payment row', size=8.5, color=TEXT, spacing=1.15)
    footer(s, 11)
    notes(s, 'Demo hook: raise a job card, close it, show the invoice appearing with parts costed from batches, then '
             'take a partial payment and show the balance move.')


def s12_reports(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '11 · Engineering highlight', 'The owner sees profit, not just turnover',
           'Bhagya', '6:15 – 6:45')
    text(s, MARGIN, 1.56, 5.68, 0.22, 'FIVE REPORTS, ONE DATASET', size=8, bold=True, color=MUTED, spc=1.1)
    reps = [('Daily financial summary', 'Revenue, FIFO cost of goods, expenses and net profit on one screen.'),
            ('Job cards report', 'Volume, status mix and turnaround time for any period.'),
            ('Sales and revenue', 'Takings split by service line and by part sold.'),
            ('Inventory valuation', 'Stock value held at real batch cost, not list price.'),
            ('Mechanic performance', 'Jobs completed and hours booked, per mechanic.')]
    for i, (t, d) in enumerate(reps):
        y = 1.88 + i * 0.94
        shape(s, MARGIN, y, 5.68, 0.84, fill=WHITE, line=BORDER, radius=0.08)
        text(s, MARGIN + 0.22, y + 0.15, 0.4, 0.24, '0%d' % (i + 1), size=7.5, bold=True, color=PRIMARY)
        text(s, MARGIN + 0.7, y + 0.13, 4.72, 0.26, t, size=9.5, bold=True, color=TEXT)
        text(s, MARGIN + 0.7, y + 0.41, 4.72, 0.34, d, size=8, color=MUTED, spacing=1.15)
    calc = [('Total revenue', 'services + parts', PRIMARY),
            ('−  FIFO cost of goods', 'batches consumed', '7C5CFC'),
            ('−  Operating expenses', 'rent, salaries, utilities', AMBER),
            ('=  Net operating profit', 'cash collected separately', GREEN)]
    for i, (a, b, col) in enumerate(calc):
        y = 1.62 + i * 0.62
        shape(s, 7.14, y, 5.57, 0.54, fill=WHITE, line=BORDER, radius=0.1)
        text(s, 7.34, y + 0.14, 3.3, 0.26, a, size=9.5, bold=True, color=col)
        text(s, 10.6, y + 0.16, 1.95, 0.24, b, size=7.5, color=MUTED, align=PP_ALIGN.RIGHT)
    bullets(s, 7.14, 4.32, 5.57, 1.5, [
        'Seven-day revenue, expense and profit trend on one chart.',
        'Export to Excel (CSV) and PDF, or print — filters preserved.',
        'Every report reads the same tables the counter writes to.',
    ], size=9, gap=9)
    shape(s, 7.14, 5.92, 5.57, 0.88, fill=INK, line=None, radius=0.07)
    text(s, 7.36, 6.04, 5.1, 0.64,
         'Backups are written next to the database and restored from Settings — the whole business fits on one USB drive.',
         size=8.5, color=LIGHT, spacing=1.22)
    footer(s, 12)
    notes(s, 'Frame it as the business case: the station can now tell, on any evening, whether the day made money — '
             'which was impossible with paper cards.')


def s13_gallery(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '12 · The finished product', 'Built, tested and packaged — not a mock-up',
           'Bhagya', '6:45 – 7:05')
    shots = [('shot_dashboard.png', 'Dashboard', 'today’s jobs, workload and stock alerts'),
             ('shot_jobcards.png', 'Job cards', 'tasks, mechanics and live repair status'),
             ('shot_inventory.png', 'Inventory', 'items, batches and reorder levels'),
             ('shot_billing.png', 'Billing', 'invoices, dues and print actions'),
             ('shot_reports.png', 'Reports', 'daily summary and seven-day trend'),
             ('shot_settings.png', 'Settings', 'users, roles and maintenance')]
    for i, (f, t, b) in enumerate(shots):
        col = i % 3
        row = i // 3
        x = MARGIN + col * 4.11
        y = 1.54 + row * 2.6
        picture(s, f, x, y, w=3.66)
        text(s, x, y + 2.36, 1.5, 0.22, t, size=9, bold=True, color=TEXT)
        text(s, x + 1.28, y + 2.36, 2.38, 0.22, b, size=7.5, color=MUTED, align=PP_ALIGN.RIGHT)
    footer(s, 13)
    notes(s, 'Move quickly here — six screens, six seconds. The live demonstration will go deeper on the same screens.')


def s14_qa(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '13 · Quality assurance', '130 cases executed, 124 passed, four defects tracked',
           'Madara', '7:05 – 7:40')
    text(s, MARGIN, 1.58, 6.0, 0.22, 'PASS RATE BY MODULE', size=8, bold=True, color=MUTED, spc=1.2)
    mods = [('User management & RBAC', 88.2, '15 / 17'), ('Job cards & bookings', 100.0, '40 / 40'),
            ('Inventory & FIFO', 96.0, '24 / 25'), ('Billing & printing', 92.3, '12 / 13'),
            ('Dashboard & reports', 100.0, '19 / 19'), ('Settings & backup', 87.5, '14 / 16')]
    for i, (lab, pct, cnt) in enumerate(mods):
        y = 1.94 + i * 0.62
        text(s, MARGIN, y, 2.15, 0.24, lab, size=8.5, color=TEXT)
        shape(s, 2.86, y + 0.06, 3.3, 0.14, fill='E7ECF6', radius=0.5, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        col = GREEN if pct == 100 else (PRIMARY if pct >= 92 else AMBER)
        shape(s, 2.86, y + 0.06, 3.3 * pct / 100.0, 0.14, fill=col, radius=0.5,
              kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        text(s, 6.28, y, 0.55, 0.24, '%.1f%%' % pct, size=8.5, bold=True, color=col, align=PP_ALIGN.RIGHT)
        text(s, 6.9, y, 0.65, 0.24, cnt, size=7.5, color=MUTED)
    shape(s, MARGIN, 5.78, 7.4, 1.0, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.24, 5.9, 2.8, 0.22, 'HOW THE CASES WERE RUN', size=7.5, bold=True, color=MUTED, spc=1.0)
    text(s, MARGIN + 0.24, 6.12, 7.0, 0.56,
         'Manual walkthrough per module against acceptance criteria, plus 8 automated Node suites for schema, FIFO math, '
         'permissions, validation and payments. Production build completes in 1.98 s.',
         size=8, color=TEXT, spacing=1.2)
    kpi(s, 8.34, 1.58, 2.1, 1.3, '95.4%', 'pass rate', GREEN, '124 of 130 cases', vsize=22)
    kpi(s, 10.56, 1.58, 2.15, 1.3, '8', 'automated suites', PRIMARY, 'schema to payments', vsize=22)
    shape(s, 8.34, 3.02, 4.37, 3.76, fill=WHITE, line=BORDER, radius=0.07, sh=True)
    text(s, 8.56, 3.16, 3.9, 0.22, 'OPEN DEFECTS — ALL TRIAGED', size=7.5, bold=True, color=MUTED, spc=1.0)
    defects = [('DEF-001', 'Settings backup call for non-admin users'),
               ('DEF-002', 'Remaining IPC guard coverage'),
               ('DEF-003', 'Overpayment check on partial payment'),
               ('DEF-004', 'Supplier permission sync in UI')]
    for i, (d, t) in enumerate(defects):
        y = 3.46 + i * 0.76
        text(s, 8.56, y, 0.8, 0.2, d, size=7.5, bold=True, color=AMBER)
        text(s, 8.56, y + 0.2, 3.9, 0.4, t, size=8.5, color=TEXT, spacing=1.15)
        if i < 3:
            shape(s, 8.56, y + 0.62, 3.95, 0.008, fill=BORDER, radius=None, kind=MSO_SHAPE.RECTANGLE)
    text(s, 8.56, 6.5, 3.95, 0.22, 'Logged in the report with reproduction steps and owners.',
         size=7.5, color=MUTED, italic=True)
    footer(s, 14)
    notes(s, 'Be honest about the 4 defects: they are logged, reproducible and listed in the final report. '
             'Claiming a perfect score is the fastest way to lose marks here.')



def s15_governance(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '14 · Project management', 'Three sprints, one backlog, no surprises',
           'Pathum', '7:40 – 8:15')
    sprints = [
        ('SPRINT 0  ·  AUG – SEP', 'Plan, specify, design', [
            'SRS, 25 user stories and 12 NFRs agreed',
            'Use case, ERD and class models reviewed',
            'Wireframes approved by the client',
            'PBKDF2 login and RBAC sidebar built'], 'Completed', PRIMARY),
        ('SPRINT 1  ·  OCTOBER', 'Build the core', [
            '19-table schema and services on SQLite WAL',
            'Job cards, customers, bookings wired end to end',
            'Interim demonstration to the supervisor',
            'First automated integration suite passing'], 'Completed', '7C5CFC'),
        ('SPRINT 2  ·  NOVEMBER', 'Complete, test, release', [
            'FIFO batches, suppliers and danger list',
            'A4 + 80 mm printing and report exports',
            '130 QA cases executed, 4 defects logged',
            'NSIS installer built and installed on site'], 'Released', GREEN),
    ]
    for i, (lab, title, items, status, col) in enumerate(sprints):
        x = MARGIN + i * 4.09
        shape(s, x, 1.58, 3.85, 2.62, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, x, 1.58, 3.85, 0.05, fill=col, radius=0.03, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        text(s, x + 0.22, 1.72, 3.4, 0.22, lab, size=7.5, bold=True, color=col, spc=1.0)
        text(s, x + 0.22, 1.96, 3.4, 0.26, title, size=11.5, bold=True, color=TEXT)
        for j, it in enumerate(items):
            text(s, x + 0.22, 2.32 + j * 0.3, 3.4, 0.28, '·  ' + it, size=8, color=MUTED, spacing=1.1)
        chip(s, x + 0.22, 3.62, 1.15, 0.34, status, fill=G_SOFT, fg=GREEN, border=G_SOFT, size=7.5)
    stats = [('25 / 25', 'JIRA stories done'), ('37', 'commits'), ('13', 'branches'),
             ('5', 'merged pull requests'), ('12', 'client & team meetings')]
    for i, (v, l) in enumerate(stats):
        x = MARGIN + i * 2.44
        shape(s, x, 4.38, 2.28, 0.86, fill=INK, line=None, radius=0.08)
        text(s, x + 0.18, 4.5, 1.9, 0.32, v, size=14, bold=True, color=WHITE)
        text(s, x + 0.18, 4.84, 1.9, 0.22, l.upper(), size=7, bold=True, color=P_LT, spc=0.6)
    shape(s, MARGIN, 5.5, 5.94, 1.16, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.24, 5.62, 5.4, 0.2, 'WHAT WENT WELL', size=7.5, bold=True, color=GREEN, spc=1.1)
    text(s, MARGIN + 0.24, 5.84, 5.45, 0.72,
         'Requirements stayed stable after Sprint 0, so the late sprints were about depth, not rework. '
         'The interim demo caught workflow gaps while they were still cheap to fix.',
         size=8, color=TEXT, spacing=1.25)
    shape(s, 6.78, 5.5, 5.93, 1.16, fill=WHITE, line=BORDER, radius=0.07)
    text(s, 7.02, 5.62, 5.4, 0.2, 'WHAT WE CHANGED', size=7.5, bold=True, color=AMBER, spc=1.1)
    text(s, 7.02, 5.84, 5.45, 0.72,
         'Feature branches replaced shared-branch merges after parallel work broke the build twice; '
         'a pre-merge test pass became mandatory before any pull request.',
         size=8, color=TEXT, spacing=1.25)
    footer(s, 15)
    notes(s, 'Agile with three sprints and a monthly retrospective. The Git evidence is on screen if the panel asks '
             'for proof of iteration — 13 branches and 5 reviewed pull requests.')


def s16_team(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '15 · Team contribution', 'Who built what — and who will answer for it',
           'Pathum', '8:15 – 8:40')
    people = [
        ('WW', 'W.M.P.R. Weerasinghe', '624692044', 'System Architect & Tech Lead', PRIMARY,
         ['Electron + React architecture and IPC contract', 'Authentication and session handling',
          'Appointments, FIFO deduction and auto-invoicing', 'Build, packaging and release'],
         'SCRUM-11 · 17 · 26 · 31'),
        ('PD', 'H.M.P.S.D.W. Herath', '724701588', 'Business Analyst & Requirements Lead', '7C5CFC',
         ['Client analysis, SRS and user stories', 'Customer and vehicle records',
          'Job card creation and mechanic assignment', 'Payments, installments and dues'],
         'SCRUM-10 · 13 · 14 · 16 · 18 · 19 · 32 · 34'),
        ('HH', 'H.M.M.P. Herath', '124700622', 'Project Coordinator & Client Liaison', GREEN,
         ['Sprint planning and client meetings', 'Role permissions and IPC guards',
          'Repair status workflow and mechanic roster', 'Settings, audit log and final QA'],
         'SCRUM-12 · 15 · 20 · 21 · 22'),
        ('BH', 'H.K. Bhagya', '224692505', 'UI/UX & Documentation Specialist', AMBER,
         ['Interface design and the design system', 'Inventory, batches and suppliers',
          'A4 / POS / sticker printing', 'Reports, exports and release documentation'],
         'SCRUM-23 · 24 · 25 · 28 · 33'),
    ]
    for i, (ini, nm, reg, role, col, owns, keys) in enumerate(people):
        x = MARGIN + i * 3.06
        shape(s, x, 1.58, 2.88, 3.62, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, x, 1.58, 2.88, 0.05, fill=col, radius=0.03, kind=MSO_SHAPE.ROUNDED_RECTANGLE)
        shape(s, x + 0.22, 1.78, 0.44, 0.44, fill=col, radius=0.5, kind=MSO_SHAPE.OVAL)
        text(s, x + 0.22, 1.88, 0.44, 0.24, ini, size=9, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        text(s, x + 0.76, 1.8, 2.0, 0.22, nm, size=10, bold=True, color=TEXT)
        text(s, x + 0.76, 2.02, 2.0, 0.2, reg, size=8, color=MUTED)
        text(s, x + 0.22, 2.34, 2.46, 0.4, role, size=8.5, bold=True, color=col, spacing=1.15)
        shape(s, x + 0.22, 2.86, 2.44, 0.008, fill=BORDER, radius=None, kind=MSO_SHAPE.RECTANGLE)
        text(s, x + 0.22, 2.96, 2.44, 0.2, 'BUILT', size=7, bold=True, color=MUTED, spc=1.0)
        for j, o in enumerate(owns):
            text(s, x + 0.22, 3.18 + j * 0.44, 2.44, 0.42, '·  ' + o, size=7.5, color=TEXT, spacing=1.15)
        text(s, x + 0.22, 4.86, 2.44, 0.24, keys, size=6.5, color=MUTED)
    shape(s, MARGIN, 5.42, CW, 1.18, fill=P_SOFT, line='D3DBFB', radius=0.07)
    text(s, MARGIN + 0.26, 5.56, 5.0, 0.24, 'INDIVIDUAL ACCOUNTABILITY', size=8.5, bold=True,
         color=PRIMARY, spc=1.2)
    text(s, MARGIN + 0.26, 5.82, 5.5, 0.62,
         'Each member presents and demonstrates the modules above, and answers questions on their own design decisions.',
         size=9, color=TEXT, spacing=1.2)
    text(s, MARGIN + 7.6, 5.56, 4.2, 0.24, 'EVIDENCE IN THE REPOSITORY', size=8.5, bold=True,
         color=PRIMARY, spc=1.2)
    text(s, MARGIN + 7.6, 5.82, 4.2, 0.62,
         'Branch history, pull requests, JIRA assignees and task notes under docs/tasks for all four members.',
         size=9, color=TEXT, spacing=1.2)
    footer(s, 16)
    notes(s, 'This slide exists because the brief scores individual participation. Point at your own name before you '
             'speak — it tells the panel which module questions to aim at you.')


def s17_ai(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '16 · AI usage', 'AI assisted the work; it never owned a decision',
           'Prabodha', '8:40 – 9:15')
    cols = [('TOOL', MARGIN, 3.2), ('WHAT IT PRODUCED', MARGIN + 3.3, 4.3),
            ('HOW WE VERIFIED IT', MARGIN + 7.9, 4.2)]
    for lab, x, w in cols:
        text(s, x, 1.56, w, 0.22, lab, size=7.5, bold=True, color=MUTED, spc=1.2)
    rows = [
        ('Gemini', 'Research and idea generation',
         'Domain concepts, comparison of existing systems and the options for batch costing.',
         'Compared with the official Node.js, SQLite and Electron documentation.',
         'Workshop practices confirmed by the client', PRIMARY),
        ('Claude', 'Specification and documentation support',
         'Requirement wording, MoSCoW prioritisation, report structure and the wireframe set.',
         'Each requirement traced to a use case and accepted or rewritten in team review.',
         'Peer-reviewed before submission', '7C5CFC'),
        ('GitHub Copilot', 'Documentation and formatting',
         'Consistency of tables, cross-references and language polish across all milestones.',
         'Layout, figures, dates and registration numbers checked against the source data.',
         'Audited by the team', GREEN),
        ('Antigravity', 'Code generation and test scaffolding',
         'Electron main process, IPC handlers, React pages, services and integration tests.',
         'Validated by the automated suites, manual QA and a review of contextIsolation.',
         'Installer tested on a clean PC', AMBER),
    ]
    for i, (tool, use, produced, verified, verified_by, col) in enumerate(rows):
        y = 1.82 + i * 0.94
        shape(s, MARGIN, y, CW, 0.84, fill=WHITE, line=BORDER, radius=0.05)
        shape(s, MARGIN, y, 0.045, 0.84, fill=col, radius=None, kind=MSO_SHAPE.RECTANGLE)
        text(s, MARGIN + 0.24, y + 0.14, 2.95, 0.26, tool, size=10, bold=True, color=TEXT)
        text(s, MARGIN + 0.24, y + 0.42, 2.95, 0.32, use, size=8, color=MUTED, spacing=1.1)
        text(s, MARGIN + 3.3, y + 0.15, 4.3, 0.56, produced, size=8, color=MUTED, spacing=1.2)
        text(s, MARGIN + 7.9, y + 0.13, 4.0, 0.22, verified_by, size=8, bold=True, color=col)
        text(s, MARGIN + 7.9, y + 0.39, 4.0, 0.4, verified, size=8, color=MUTED, spacing=1.2)
    shape(s, MARGIN, 5.86, CW, 0.8, fill=INK, line=None, radius=0.07)
    text(s, MARGIN + 0.26, 5.98, 11.4, 0.58,
         'No client data, credentials or personal information was pasted into any tool. The full declaration — tools, '
         'prompts and verification — is in Appendix F of the final report.',
         size=8.5, color=LIGHT, spacing=1.25)
    footer(s, 17)
    notes(s, 'The panel explicitly asks about AI. Lead with the verification column, not the tool list: what matters '
             'is that a human could defend every line in the demo.')


def s18_limits(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '17 · Limitations & next steps', 'What version 1.0 does not do — and what comes next',
           'Madara', '9:15 – 9:45')
    text(s, MARGIN, 1.56, 5.6, 0.22, 'HONEST LIMITATIONS OF THE RELEASE', size=8, bold=True, color=MUTED, spc=1.1)
    lims = ['Single workstation — two machines cannot share the database yet.',
            'No automatic cloud backup; the owner must run it from Settings.',
            'No customer portal, SMS or e-mail — reminders are printed.',
            'Full accounting (payroll, tax filing, auditing) is out of scope.',
            'Data quality still depends on correct entry at the counter.']
    for i, t in enumerate(lims):
        y = 1.86 + i * 0.66
        shape(s, MARGIN, y, 5.6, 0.56, fill=WHITE, line=BORDER, radius=0.08)
        text(s, MARGIN + 0.18, y + 0.16, 0.3, 0.24, '%d' % (i + 1), size=8, bold=True, color=AMBER)
        text(s, MARGIN + 0.5, y + 0.14, 4.95, 0.3, t, size=8.5, color=TEXT, spacing=1.1)
    text(s, 6.62, 1.56, 6.1, 0.22, 'RECOMMENDED NEXT RELEASES', size=8, bold=True, color=MUTED, spc=1.1)
    nxt = [('Local-network multi-terminal', 'Two counters share one SQLite instance with a lock manager.', PRIMARY),
           ('Scheduled backup + restore test', 'Nightly copy to a USB drive or a synced folder, verified monthly.', '7C5CFC'),
           ('SMS / WhatsApp service reminders', 'Pull from the sticker register, send a day before the due date.', GREEN),
           ('Barcode stock intake', 'Scan parts at goods receipt to remove typing errors entirely.', AMBER),
           ('Photo evidence on job cards', 'Phone photos stored with the job for warranty and insurance claims.', '0EA5A5')]
    for i, (t, b, col) in enumerate(nxt):
        y = 1.86 + i * 0.92
        shape(s, 6.62, y, 6.09, 0.82, fill=WHITE, line=BORDER, radius=0.06, sh=True)
        shape(s, 6.62, y, 0.045, 0.82, fill=col, radius=None, kind=MSO_SHAPE.RECTANGLE)
        text(s, 6.84, y + 0.13, 5.6, 0.24, t, size=9.5, bold=True, color=TEXT)
        text(s, 6.84, y + 0.38, 5.6, 0.4, b, size=8, color=MUTED, spacing=1.15)
    shape(s, MARGIN, 5.4, 5.6, 1.3, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.24, 5.54, 5.1, 0.22, 'WHAT THE CLIENT HAS TODAY', size=7.5, bold=True, color=GREEN, spc=1.0)
    text(s, MARGIN + 0.24, 5.78, 5.15, 0.86,
         'Every invoice, job card and stock movement recorded digitally, daily profit visible, and the data on the '
         'station’s own machine — no monthly fee, no dependency on the internet.',
         size=8, color=TEXT, spacing=1.25)
    footer(s, 18)
    notes(s, 'Never hide limitations. Name them, then name the fix and the order you would do it in — that is what '
             'separates engineering judgement from guesswork.')


def s19_demo(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, '18 · Live demonstration', 'Five minutes, six steps, the real application',
           'All four', '0:00 – 5:00')
    steps = [
        ('01', 'Sign in & permissions', 'Two roles, one refused action', '0:00 – 0:45', PRIMARY),
        ('02', 'Customer & booking', 'Intake with phone validation', '0:45 – 1:30', '7C5CFC'),
        ('03', 'Job card & mechanic', 'Tasks, assignment, status', '1:30 – 2:15', '0EA5A5'),
        ('04', 'Parts & FIFO', 'Issue a part, watch the batch', '2:15 – 3:00', GREEN),
        ('05', 'Invoice & printing', 'Close, bill, print A4 + POS', '3:00 – 3:55', AMBER),
        ('06', 'Reports & backup', 'Daily profit and a backup', '3:55 – 4:40', RED),
    ]
    for i, (n, t, d, tm, col) in enumerate(steps):
        x = MARGIN + i * 2.02
        shape(s, x, 1.6, 1.88, 2.18, fill=WHITE, line=BORDER, radius=0.07)
        shape(s, x + 0.18, 1.76, 0.36, 0.36, fill=col, radius=0.5, kind=MSO_SHAPE.OVAL)
        text(s, x + 0.18, 1.84, 0.36, 0.22, n, size=8, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        text(s, x + 0.18, 2.24, 1.6, 0.5, t, size=9.5, bold=True, color=TEXT, spacing=1.1)
        text(s, x + 0.18, 2.78, 1.56, 0.5, d, size=7.5, color=MUTED, spacing=1.2)
        text(s, x + 0.18, 3.32, 1.56, 0.22, tm, size=7.5, bold=True, color=col)
        if i < 5:
            text(s, x + 1.9, 2.45, 0.16, 0.24, '›', size=12, bold=True, color='B9C4DA')
    shape(s, MARGIN, 4.1, 7.9, 2.6, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.26, 4.24, 6.6, 0.22, 'WHAT THE PANEL SHOULD WATCH', size=7.5, bold=True, color=MUTED, spc=1.0)
    bullets(s, MARGIN + 0.26, 4.52, 7.35, 2.0, [
        'A refused permission with the reason shown, not a hidden button.',
        'Stock deducted from the oldest batch, with the batch list updating live.',
        'An invoice generated from the job card — no typing, no calculator.',
        'A4 and 80 mm print previews, and a backup file written to disk.',
    ], size=8.5, gap=6, spacing=1.2)
    shape(s, 8.78, 4.1, 3.93, 2.6, fill=INK, line=None, radius=0.07)
    text(s, 9.0, 4.24, 3.5, 0.22, 'IF SOMETHING FAILS', size=7.5, bold=True, color=P_LT, spc=1.0)
    text(s, 9.0, 4.74, 3.5, 1.8,
         'The database is seeded, so the flow can be repeated.\n\nA recorded walkthrough is kept as a fallback, '
         'and the installer is on a second machine.\n\nNo step depends on the internet.',
         size=8.5, color=LIGHT, spacing=1.3)
    footer(s, 19)
    notes(s, 'Hand over to the application here and keep this slide in the background. Assign each step to its owner: '
             'Madara signs in and refuses an action, Prabodha creates, Bhagya runs FIFO and printing, Pathum closes '
             'with reports and backup.')


def s20_close(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    dark_bg(s)
    eyebrow_text(s, 0.85, 0.94, 7.0, 'Milestone 7 · Final presentation', P_LT)
    text(s, 0.85, 1.34, 7.4, 0.9, 'Thank you.', size=44, bold=True, color=WHITE, spacing=1.0)
    text(s, 0.85, 2.28, 6.8, 0.4, 'Questions, feedback and any part of the system you would like to see again.',
         size=12, color=MUT_L, spacing=1.2)
    shape(s, 0.85, 2.92, 0.85, 0.045, fill=PRIMARY, radius=None, kind=MSO_SHAPE.RECTANGLE)
    items = [('100%', 'offline operation'),
             ('95.4%', 'QA pass rate'),
             ('19', 'tables, one workstation'),
             ('1', 'Windows installer')]
    for i, (v, l) in enumerate(items):
        x = 0.85 + i * 1.68
        text(s, x, 3.24, 1.6, 0.34, v, size=17, bold=True, color=WHITE)
        text(s, x, 3.62, 1.55, 0.4, l, size=8, color=MUT_L, spacing=1.15)
    text(s, 0.85, 4.62, 7.0, 0.22, 'TEAM CODELAB · GROUP 47', size=9, bold=True, color=MUT_L, spc=1.4)
    text(s, 0.85, 4.9, 7.2, 0.8,
         'H.M.P.S.D.W. Herath  ·  W.M.P.R. Weerasinghe  ·  H.M.M.P. Herath  ·  H.K. Bhagya',
         size=10, color=LIGHT, spacing=1.4)
    text(s, 0.85, 5.62, 7.0, 0.24, 'Final presentation · 08 December 2026 · Niyamgamdora, Kothmale',
         size=8.5, color=MUT_L)
    text(s, 0.85, 6.3, 7.2, 0.24,
         'EER4189 Software Design in Group  ·  Client: Mr. H.K.C. Karunathilaka  ·  Supervisor: Ms. Kelani Bandara',
         size=8, color=MUT_L)
    picture(s, 'shot_settings.png', 8.1, 1.2, w=4.6, border='25406E', sh=True)
    text(s, 8.1, 4.28, 4.6, 0.24, 'Omega Engineers Service Station · Settings & backup',
         size=7.5, color=MUT_L, align=PP_ALIGN.CENTER)
    shape(s, 8.1, 4.72, 4.6, 0.92, fill='13264A', line='25406E', radius=0.09)
    text(s, 8.32, 4.86, 4.2, 0.22, 'THE BUILD YOU JUST SAW', size=7, bold=True, color=P_LT, spc=1.0)
    text(s, 8.32, 5.08, 4.2, 0.44, 'Same installer, same database, still no network cable.', size=9, color=WHITE)
    footer(s, 20, dark=True)
    notes(s, 'Stop talking at the slide. Invite the first question and route it to the owner of that module.')


# ---------------------------------------------------------------- appendix

def a1_nfr(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, 'Appendix A · Non-functional requirements', 'Twelve targets, and how each was verified')
    nfrs = [
        ('NFR-01', 'Performance', 'Common actions complete in under 3 s', 'Timed walkthrough on the site PC'),
        ('NFR-02', 'Availability', 'Full function with no network', 'Tested with Wi-Fi disabled'),
        ('NFR-03', 'Security', 'Salted PBKDF2, role-checked IPC', 'Permission and auth suites'),
        ('NFR-04', 'Usability', 'Task reachable in ≤ 3 actions', 'Screen review with the client'),
        ('NFR-05', 'Reliability', 'Stock issue is all-or-nothing', 'FIFO integration tests'),
        ('NFR-06', 'Recoverability', 'Backup and restore from Settings', 'Restore tested on seeded data'),
        ('NFR-07', 'Compatibility', 'Windows 10/11, 1366×768 and above', 'Clean-PC installer test'),
        ('NFR-08', 'Printing', 'A4 invoice and 80 mm receipt', 'Physical print test on site'),
        ('NFR-09', 'Integrity', 'Foreign keys and validation guards', 'Schema and validation suites'),
        ('NFR-10', 'Maintainability', 'Layered services, documented modules', 'docs/ folders in the repository'),
        ('NFR-11', 'Auditability', 'Critical actions written to the log', 'Audit-log review in Settings'),
        ('NFR-12', 'Scalability', 'Years of job cards on one station', 'Indexed schema and WAL mode'),
    ]
    for i, (code, cat, req, ver) in enumerate(nfrs):
        col_i = i // 6
        row_i = i % 6
        x = MARGIN + col_i * 6.18
        y = 1.62 + row_i * 0.78
        shape(s, x, y, 5.91, 0.68, fill=WHITE, line=BORDER, radius=0.07)
        text(s, x + 0.18, y + 0.12, 0.75, 0.22, code, size=7.5, bold=True, color=PRIMARY)
        text(s, x + 0.18, y + 0.36, 1.4, 0.22, cat.upper(), size=6.5, bold=True, color=MUTED, spc=0.6)
        text(s, x + 1.0, y + 0.12, 2.25, 0.46, req, size=7.5, color=TEXT, spacing=1.15)
        text(s, x + 3.3, y + 0.12, 2.45, 0.46, ver, size=7.5, color=MUTED, spacing=1.15)
    footer(s, 21)
    notes(s, 'Backup slide for "how did you verify performance/security". Point at the verification column.')


def a2_jira(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, 'Appendix B · Traceability', 'All 25 user stories, one backlog, all done')
    rows = [
        ('SCRUM-10', 'US-UM-01', 'Create user accounts and roles', 'PD'),
        ('SCRUM-11', 'US-UM-02', 'Secure login with PBKDF2', 'WW'),
        ('SCRUM-12', 'US-UM-03', 'Role-based module permissions', 'HH'),
        ('SCRUM-13', 'US-UM-04', 'Change own password', 'PD'),
        ('SCRUM-14', 'US-UM-05', 'Deactivate user accounts', 'PD'),
        ('SCRUM-15', 'US-UM-06', 'Admin audit log', 'HH'),
        ('SCRUM-16', 'US-JC-01', 'Customer intake and search', 'PD'),
        ('SCRUM-17', 'US-JC-02', 'Appointments and clash guard', 'WW'),
        ('SCRUM-18', 'US-JC-03', 'Job card from appointment', 'PD'),
        ('SCRUM-19', 'US-JC-04', 'Assign mechanic to a job', 'PD'),
        ('SCRUM-20', 'US-JC-05', 'Update repair status', 'HH'),
        ('SCRUM-21', 'US-JC-06', 'Close job and raise invoice', 'HH'),
        ('SCRUM-22', 'US-JC-07', 'Maintain mechanic list', 'HH'),
        ('SCRUM-23', 'US-REP-01', 'Business summary reports', 'BH'),
        ('SCRUM-24', 'US-INV-01', 'Stock items and categories', 'BH'),
        ('SCRUM-25', 'US-INV-02', 'Supplier purchase invoice', 'BH'),
        ('SCRUM-26', 'US-INV-03', 'Auto deduction on job issue', 'WW'),
        ('SCRUM-27', 'US-REP-02', 'Export PDF and Excel', 'Team'),
        ('SCRUM-28', 'US-INV-04', 'Stock danger list', 'BH'),
        ('SCRUM-29', 'US-INV-05', 'Supplier records', 'Team'),
        ('SCRUM-30', 'US-REP-03', 'Date filters on reports', 'Team'),
        ('SCRUM-31', 'US-BILL-01', 'Auto bill on job closure', 'WW'),
        ('SCRUM-32', 'US-BILL-02', 'Payments and installments', 'PD'),
        ('SCRUM-33', 'US-BILL-03', 'A4 and POS thermal printing', 'BH'),
        ('SCRUM-34', 'US-BILL-04', 'Outstanding dues list', 'PD'),
    ]
    for half in (0, 1):
        chunk = rows[:13] if half == 0 else rows[13:]
        x = MARGIN + half * 6.18
        y = 1.58
        text(s, x, y, 0.95, 0.2, 'KEY', size=6.5, bold=True, color=MUTED, spc=0.8)
        text(s, x + 0.98, y, 1.0, 0.2, 'STORY', size=6.5, bold=True, color=MUTED, spc=0.8)
        text(s, x + 2.02, y, 3.0, 0.2, 'TITLE', size=6.5, bold=True, color=MUTED, spc=0.8)
        text(s, x + 5.2, y, 0.7, 0.2, 'OWNER', size=6.5, bold=True, color=MUTED, spc=0.8)
        for i, (k, st, ti, ow) in enumerate(chunk):
            yy = 1.84 + i * 0.375
            if i % 2 == 0:
                shape(s, x - 0.06, yy - 0.03, 5.98, 0.34, fill=WHITE, radius=0.1,
                      kind=MSO_SHAPE.ROUNDED_RECTANGLE)
            text(s, x, yy + 0.02, 0.95, 0.2, k, size=7, bold=True, color=PRIMARY)
            text(s, x + 0.98, yy + 0.02, 1.0, 0.2, st, size=7, color=MUTED)
            text(s, x + 2.02, yy + 0.02, 3.1, 0.2, ti, size=7, color=TEXT)
            text(s, x + 5.2, yy + 0.02, 0.7, 0.2, ow, size=7, bold=True, color=MUTED)
    footer(s, 22)
    notes(s, 'Owner initials map to the team: WW Pathum, PD Prabodha, HH Madara, BH Bhagya.')


def a3_evidence(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, 'Appendix C · Test evidence', 'Defect log and the automated suites behind the numbers')
    text(s, MARGIN, 1.56, 6.0, 0.22, 'TRACKED DEFECTS', size=7.5, bold=True, color=MUTED, spc=1.1)
    defects = [('DEF-001', 'Settings', 'Non-admin call reached the backup routine', 'Medium'),
               ('DEF-002', 'IPC', 'Remaining handlers without role guards', 'High'),
               ('DEF-003', 'Payments', 'Partial payment could exceed the balance', 'High'),
               ('DEF-004', 'Inventory', 'Supplier permissions out of sync in the UI', 'Low')]
    heads = [('ID', 0.0), ('MODULE', 0.85), ('ISSUE', 1.95), ('SEV', 4.9)]
    for h, dx in heads:
        text(s, MARGIN + dx, 1.84, 1.0, 0.2, h, size=6.5, bold=True, color=MUTED, spc=0.8)
    for i, (d, m, t, sev) in enumerate(defects):
        y = 2.1 + i * 0.62
        shape(s, MARGIN, y, 5.9, 0.54, fill=WHITE, line=BORDER, radius=0.08)
        text(s, MARGIN + 0.16, y + 0.15, 0.8, 0.22, d, size=7.5, bold=True, color=AMBER)
        text(s, MARGIN + 0.95, y + 0.15, 1.0, 0.22, m, size=7.5, color=MUTED)
        text(s, MARGIN + 1.95, y + 0.12, 2.9, 0.34, t, size=7.5, color=TEXT, spacing=1.1)
        col = RED if sev == 'High' else (AMBER if sev == 'Medium' else GREEN)
        text(s, MARGIN + 4.9, y + 0.15, 0.8, 0.22, sev, size=7.5, bold=True, color=col)
    shape(s, MARGIN, 4.86, 5.9, 1.42, fill=WHITE, line=BORDER, radius=0.07)
    text(s, MARGIN + 0.24, 5.0, 5.2, 0.22, 'RESULT SUMMARY', size=7.5, bold=True, color=MUTED, spc=1.0)
    text(s, MARGIN + 0.24, 5.24, 5.4, 0.92,
         '130 cases designed · 124 passed (95.4%) · 6 failed at first execution, of which 4 remained open at '
         'submission and are listed here. Every failure was reproduced, documented with steps and assigned an owner.',
         size=8, color=TEXT, spacing=1.3)
    text(s, 6.98, 1.56, 5.7, 0.22, 'AUTOMATED NODE SUITES', size=7.5, bold=True, color=MUTED, spc=1.1)
    suites = [('integration.test.cjs', 'Schema, FIFO math, invoice and payment happy paths'),
              ('appointments-fifo-billing.test.cjs', 'Booking clashes and stock consumption'),
              ('auth-admin-access.test.cjs', 'First-login reset, lockout, admin-only actions'),
              ('role-permissions.test.cjs', 'Module and action level permission checks'),
              ('customer-validation.test.cjs', 'Sri Lankan phones, duplicates, NIC rules'),
              ('inventory-validation.test.cjs', 'SKU, category and negative stock guards'),
              ('payments-integrity.test.cjs', 'Overpayment, void and split tender'),
              ('reports-validation.test.cjs', 'Report totals against seeded data')]
    for i, (f, d) in enumerate(suites):
        y = 1.86 + i * 0.56
        shape(s, 6.98, y, 5.73, 0.48, fill=WHITE, line=BORDER, radius=0.1)
        shape(s, 7.14, y + 0.17, 0.14, 0.14, fill=GREEN, radius=0.5, kind=MSO_SHAPE.OVAL)
        text(s, 7.4, y + 0.05, 2.6, 0.2, f, size=7, bold=True, color=TEXT)
        text(s, 7.4, y + 0.24, 5.1, 0.2, d, size=6.8, color=MUTED)
    footer(s, 23)
    notes(s, 'If a defect is challenged in the panel, this is the slide: reproduction, owner and status are documented.')


def a4_design(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    content_bg(s)
    header(s, 'Appendix D · Design evidence', 'Activity and use case models behind the workflow')
    shape(s, MARGIN, 1.58, 6.3, 4.7, fill=WHITE, line=BORDER, radius=0.05, sh=True)
    picture(s, 'fig_usecase.png', MARGIN + 0.18, 1.76, w=5.94, sh=False)
    text(s, MARGIN + 0.22, 5.92, 6.0, 0.26, 'Overall use case model — actors and goals across five modules',
         size=8, color=MUTED)
    shape(s, 7.1, 1.58, 5.61, 4.7, fill=WHITE, line=BORDER, radius=0.05, sh=True)
    picture(s, 'fig_activity.png', 7.28, 1.76, h=4.1, sh=False)
    text(s, 7.32, 5.92, 5.2, 0.26, 'Activity model — job card intake through billing and closure',
         size=8, color=MUTED)
    footer(s, 24)
    notes(s, 'Use only if the panel wants to go deeper into modelling.')


# ---------------------------------------------------------------- main

def main():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    prs.core_properties.title = 'Service Station Management System — Final Presentation (Milestone 7)'
    prs.core_properties.author = 'Team CodeLab (Group 47) — EER4189'
    prs.core_properties.subject = 'Omega Engineers Service Station'

    for fn in (s01_title, s02_session, s03_problem, s04_objectives, s05_why, s06_modules, s07_arch,
               s08_security, s09_design, s10_fifo, s11_billing, s12_reports, s13_gallery, s14_qa,
               s15_governance, s16_team, s17_ai, s18_limits, s19_demo, s20_close,
               a1_nfr, a2_jira, a3_evidence, a4_design):
        fn(prs)

    prs.save(OUT)
    print('saved', OUT, len(prs.slides.__iter__.__self__._sldIdLst))


if __name__ == '__main__':
    main()
