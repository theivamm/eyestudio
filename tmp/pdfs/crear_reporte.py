from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, white
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
import fitz
import json

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output' / 'pdf' / 'Reporte_contenido_German_Muchico_6_meses.pdf'
TMP = ROOT / 'tmp' / 'pdfs'
pdfmetrics.registerFont(TTFont('Arial', 'C:/Windows/Fonts/arial.ttf'))
pdfmetrics.registerFont(TTFont('Arial-Bold', 'C:/Windows/Fonts/arialbd.ttf'))
pdfmetrics.registerFontFamily('Arial', normal='Arial', bold='Arial-Bold', italic='Arial', boldItalic='Arial-Bold')
W, H = 595.276, 841.89
M, CW = 44, 507.276
INK = '#142C32'
TEAL = '#067667'
MUTED = '#56686B'
BG = '#F7F8F5'
LINE = '#D9E2DE'
PALE = '#E6F1EB'
c = canvas.Canvas(str(OUT), pagesize=(W,H))
c.setTitle('Germán Muchico | Reporte de contenido | Balance de 6 meses')
c.setAuthor('Reporte de gestión de contenido')
c.setSubject('Entregas, logros y propuesta de continuidad de contenido')

def rect(x,top,w,h,color,r=0):
    c.setFillColor(HexColor(color))
    if r: c.roundRect(x,H-top-h,w,h,r,stroke=0,fill=1)
    else: c.rect(x,H-top-h,w,h,stroke=0,fill=1)

def para(text,x,top,w,size=12,color=INK,bold=False,leading=None,maxh=None):
    st=ParagraphStyle('p',fontName='Arial-Bold' if bold else 'Arial',fontSize=size,
                      leading=leading or size*1.35,textColor=HexColor(color),spaceAfter=0)
    p=Paragraph(text,st)
    _, h=p.wrap(w,2000)
    if maxh is not None: assert h <= maxh, (text,h,maxh)
    p.drawOn(c,x,H-top-h)
    return h

def rule(top): rect(M,top,CW,0.7,LINE)
def label(text,top,color=TEAL): para(text,M,top,CW,9.5,color,True)

def base(n,title):
    rect(0,0,W,H,BG)
    para('GERMÁN MUCHICO',M,27,260,9,INK,True)
    para(title,W-210,27,166,9,MUTED)
    rule(49)
    rule(798)
    para('CONTENIDO  /  BALANCE + PROPUESTA DE 6 MESES',M,811,420,8,MUTED)
    para(f'{n} / 4',W-77,811,40,8,INK,True)

def pill(text,url,x,top,w):
    rect(x,top,w,26,PALE,6)
    para(text,x+11,top+6,w-22,10,TEAL,True,maxh=15)
    c.linkURL(url,(x,H-top-26,x+w,H-top),relative=0,thickness=0)

# PAGE 1: a complete executive summary, with no standalone cover.
base(1,'01  /  LOGROS')
rect(M,69,CW,246,INK,12)
para('REPORTE DE CONTENIDO',M+23,89,CW-46,10,'#9FE0C6',True)
para('6 meses construyendo<br/>presencia digital.',M+23,119,CW-46,31,'#FFFFFF',True,leading=35,maxh=75)
para('Objetivo: mejorar la imagen pública de Germán Muchico con contenido sobre su trayectoria, su experiencia y su actividad profesional.',M+23,208,CW-46,13,'#E1ECE8',leading=18,maxh=75)

stats=[('02','sitios web'),('18','reels producidos'),('YouTube','perfil creado')]
for i,(number,desc) in enumerate(stats):
    x=M+i*174
    rect(x,331,159,87,'#FFFFFF',8)
    para(number,x+15,343,130,27 if i<2 else 21,TEAL,True)
    para(desc,x+15,383,135,11,MUTED)

label('LOGROS DE CONTENIDO',441)
items=[
 ('Una presentación profesional propia','Se reunió contenido sobre su trayectoria y su actividad en un sitio personal.'),
 ('Su conocimiento, en distintos formatos','Las charlas se convirtieron en 18 piezas breves y se sumaron notas de blog.'),
 ('Espacios para sostener su presencia','Se crearon sitios y perfiles sociales para publicar contenido asociado a su nombre y a su profesión.'),
]
for i,(title,body) in enumerate(items):
    top=471+i*77
    rect(M,top+3,4,48,TEAL,2)
    para(title,M+17,top,CW-17,14,INK,True)
    para(body,M+17,top+25,CW-17,11.5,MUTED,leading=15,maxh=32)

rect(M,715,CW,64,PALE,8)
para('La base de contenido está creada.',M+15,726,CW-30,13,TEAL,True)
para('Su efecto en Google y en la percepción pública debe medirse; este balance acredita trabajo de contenido.',M+15,748,CW-30,10.5,INK,leading=14,maxh=29)
c.showPage()

# PAGE 2: all supplied activities, the role of each one, and direct delivery links.
base(2,'02  /  ENTREGAS')
label('QUÉ SE HIZO Y PARA QUÉ',71)
para('Las entregas, una por una.',M,94,CW,26,INK,True)
para('Cada botón abre el sitio, el material o el perfil correspondiente.',M,135,CW,11.5,MUTED)

rows=[
 ('01','Web personal',
  'Se creó germanmuchico.com para presentar quién es, su trayectoria, su especialidad y su actividad en logística y comercio exterior.',
  'Valor: un lugar propio para consultar y compartir su perfil profesional.',
  'Abrir germanmuchico.com','https://germanmuchico.com/',215),
 ('02','Web temática + notas de blog',
  'Se creó comercioexterior.pro como un espacio de su sector. Se incorporaron notas de blog a la web y menciones a Germán vinculadas con su actividad.',
  'Valor: aportar información sobre su profesión y relacionar su nombre con ella.',
  'Abrir comercioexterior.pro','https://comercioexterior.pro/',224),
 ('03','18 reels a partir de charlas',
  'Se produjeron 18 piezas cortas mediante recortes de charlas, destinadas a alimentar las redes sociales con su voz y sus conocimientos.',
  'Valor: convertir material extenso en contenido breve y reutilizable.',
  'Ver las 18 piezas en Drive','https://drive.google.com/drive/folders/1dBpiI_Qda7lYkrMtRpN8yZ6F9f5SkIs3',222),
 ('04','Creación de perfiles sociales',
  'Se crearon perfiles en redes sociales, entre ellos el canal de YouTube @germuchico, como espacios para difundir contenido profesional.',
  'Valor: disponer de canales propios para distribuir y reunir sus videos.',
  'Abrir YouTube / @germuchico','https://www.youtube.com/@germuchico',249),
]
for i,(num,title,body,value,link,url,bw) in enumerate(rows):
    top=176+i*144
    para(num,M,top,35,12,TEAL,True)
    x=M+43
    para(title,x,top,CW-43,15,INK,True)
    para(body,x,top+27,CW-43,11.5,INK,leading=15.2,maxh=47)
    para(value,x,top+77,CW-43,10.5,MUTED,leading=14,maxh=29)
    pill(link,url,x,top+108,bw)
    if i<3: rule(top+140)

para('Base del balance: entregas informadas por el responsable de contenido y revisión del sitio personal. La cifra de 18 corresponde a piezas producidas.',M,764,CW,8.5,MUTED,leading=11,maxh=25)
c.showPage()

# PAGE 3: proposed content, opportunities and improvements, month by month.
base(3,'03  /  PLAN MENSUAL')
label('PROPUESTA / PRÓXIMOS 6 MESES',71)
para('Qué hacer, mes por mes.',M,94,CW,26,INK,True)
para('Cada mes: 4 videos cortos + 2 notas de blog + 1 revisión de resultados. Los temas orientan ambos formatos.',M,139,CW,12,MUTED,leading=16,maxh=34)

months=[
 ('01','Presentar su trayectoria',
  'Quién es, su experiencia y su visión del comercio exterior.',
  'Unificar biografías y mensajes. Registrar métricas iniciales.'),
 ('02','Mostrar cómo trabaja',
  'Cómo planificar una operación y qué errores evitar.',
  'Primera entrevista profesional con filmmaker, como opción.'),
 ('03','Responder dudas del sector',
  'Costos, plazos y documentación: una pregunta por video.',
  'Crear una sección de preguntas frecuentes y enlazar videos y notas.'),
 ('04','Compartir experiencia concreta',
  'Casos reales autorizados: desafío, decisión y aprendizaje.',
  'Proponer entrevistas o colaboraciones con profesionales del sector.'),
 ('05','Aportar visión de actualidad',
  'Desafíos del sector y futuro de la logística, con datos verificados.',
  'Segunda filmación opcional. Renovar portadas y material visual.'),
 ('06','Consolidar lo que funciona',
  'Ideas clave del semestre y nuevas respuestas a temas de interés.',
  'Comparar métricas y priorizar los temas con mejor respuesta.'),
]
for i,(num,title,content,improvement) in enumerate(months):
    top=198+i*86
    rect(M,top,CW,78,'#FFFFFF',7)
    para('MES '+num,M+12,top+12,57,9,TEAL,True)
    x=M+78
    para(title,x,top+9,CW-90,13,INK,True)
    para('<b>Contenido:</b> '+content,x,top+30,CW-90,10.5,INK,leading=13,maxh=27)
    para('<b>Mejora:</b> '+improvement,x,top+49,CW-90,10.5,MUTED,leading=13,maxh=27)

rect(M,727,CW,52,PALE,7)
para('En 6 meses: 24 videos cortos + 12 notas de blog.',M+13,736,CW-26,12,TEAL,True)
para('Volumen propuesto, sujeto a material disponible y aprobación de contenidos.',M+13,758,CW-26,9,MUTED,maxh=13)
c.showPage()

# PAGE 4: optional professional production and the concrete value of continuity.
base(4,'04  /  VIDEO PROFESIONAL')
label('OPORTUNIDAD / PRODUCCIÓN CON FILMMAKER',71)
para('Generar material propio<br/>de mayor calidad.',M,94,CW,26,INK,True,leading=31)
para('Propuesta opcional: dos jornadas de filmación, en los meses 2 y 5, para mostrar su experiencia con buena imagen, sonido y una entrevista preparada.',M,171,CW,12,MUTED,leading=16,maxh=49)

rect(M,242,CW,122,INK,10)
para('QUÉ SE PROPONE OBTENER POR JORNADA',M+18,257,CW-36,9.5,'#9FE0C6',True)
para('1 entrevista principal + 4 a 6 recortes',M+18,285,CW-36,20,'#FFFFFF',True,maxh=29)
para('Entrevista de 8 a 12 minutos para YouTube y la web. Clips de 30 a 60 segundos para redes, más tomas de apoyo.',M+18,323,CW-36,11.5,'#E1ECE8',leading=15,maxh=32)

label('CÓMO SE PRODUCE',389)
steps=[
 ('Preparar','Elegir temas, definir preguntas y ordenar los mensajes de cada entrevista.'),
 ('Filmar','Coordinar al filmmaker, la locación, la iluminación, el sonido y las tomas de apoyo.'),
 ('Editar y distribuir','Editar, subtitular y diseñar portadas. Adaptar las piezas para YouTube, redes y web.'),
]
for i,(title,body) in enumerate(steps):
    top=417+i*59
    para(f'0{i+1}',M,top,30,10,TEAL,True)
    para(title,M+35,top,CW-35,12,INK,True)
    para(body,M+35,top+20,CW-35,11,MUTED,leading=14,maxh=30)

rule(600)
para('Por qué continuar el servicio',M,620,CW,17,INK,True)
para('Mantener activas las webs y redes, sumar material original y ajustar el contenido según su respuesta. Cada filmación deja una reserva de piezas para sostener las publicaciones.',M,653,CW,12,INK,leading=16,maxh=50)

rect(M,720,CW,62,PALE,7)
para('La filmación alimenta el calendario mensual.',M+13,730,CW-26,12,TEAL,True)
para('Los recortes integran los 24 videos propuestos; las entrevistas largas se suman. Producción opcional, con alcance y presupuesto a coordinar.',M+13,751,CW-26,9.5,INK,leading=12.5,maxh=26)
c.showPage()
c.save()

# Text, geometry, link targets, and rendered-page checks.
doc=fitz.open(OUT)
assert len(doc)==4
urls=[]
for i,page in enumerate(doc):
    for block in page.get_text('blocks'):
        x0,y0,x1,y1,*_=block
        assert x0>=0 and y0>=0 and x1<=W+1 and y1<=H+1, block
    urls.extend(link.get('uri') for link in page.get_links() if link.get('uri'))
    page.get_pixmap(matrix=fitz.Matrix(1.5,1.5),alpha=False).save(TMP/f'pagina_{i+1}.png')
expected=[r[5] for r in rows]
assert sorted(urls)==sorted(expected), (urls,expected)
text='\n'.join(page.get_text() for page in doc)
(TMP/'texto_extraido.txt').write_text(text,encoding='utf-8')
print(json.dumps({'file':str(OUT),'pages':len(doc),'links':urls,'words':len(text.split()),'bytes':OUT.stat().st_size},ensure_ascii=False))
