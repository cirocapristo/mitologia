# Mitología

Juego 3D de mundo abierto ambientado en la mitología griega. Hecho con Vite, Three.js y Rapier (física).

```bash
npm install
npx vite          # desarrollo
npx vite build    # compilación en dist/
```

## El Partenón

Cerca del altar de Zeus, unos 110 m al noreste, hay una reconstrucción del Partenón a escala 1:1. Está tal como se cree que era al terminarse (447–432 a. C.), no como la ruina actual. Todo el código está en `src/world/Parthenon.js`.

### Cómo está construido

No usa modelos 3D ni fotografías externas: todo el edificio se genera por código a partir de medidas publicadas. Google Street View no se usó: su API no estaba disponible y sus condiciones de uso no permiten sacar geometría de sus imágenes.

**Medidas del edificio real**

- Estilóbato de 30,88 × 69,50 m sobre una crepidoma de tres escalones de unos 53 cm.
- Dórico octástilo períptero: 8 × 17 columnas (46) de 10,43 m de alto, con 1,905 m de diámetro abajo, unos 1,48 m arriba y 20 estrías.
- Intercolumnio de 4,296 m, reducido a unos 3,68 m en las esquinas (contracción angular).
- Entablamento con arquitrabe y friso de unos 1,35 m cada uno, 92 metopas y triglifos encima de cada columna y de cada intercolumnio.
- Frontones de 28,55 m de ancho y 3,45 m de alto en el centro.
- Naos de 29,8 × 19,2 m con columnata interior en U de dos pisos. Opistodomo con cuatro columnas. Pórticos hexástilos en ambos extremos.
- Orientación este-oeste, como el original, con la entrada al este y una rampa de acceso en ese lado.

**Refinamientos ópticos**

- El estilóbato está curvado: sube 11 cm en el centro de los lados largos y 6 cm en los cortos. La curva se aplica a todo lo que se apoya en él.
- Éntasis: las columnas se ensanchan ligeramente a media altura.
- Las columnas se inclinan unos 7 cm hacia el interior.
- Las columnas de esquina son un 2 % más gruesas.

**Geometría y rendimiento**

- Las columnas son geometría propia (fuste estriado con éntasis, equino con anillos y ábaco) dibujada con `InstancedMesh`. A más de 170 m se cambian por una versión simplificada.
- Toda la estructura (escalones, muros, entablamento, frontones) se fusiona en una sola malla para reducir llamadas de dibujo.
- Las estatuas de los frontones reutilizan las figuras de los dioses del juego y se fusionan en una sola malla sin sombra. Las de los frontones se ocultan a más de 260 m y la Atenea Pártenos a más de 90 m.
- El terreno se allana bajo el templo (`flattenSite`) y en el recinto no se generan árboles, ruinas ni aldeas.

**Policromía y relieves**

- Mármol pentélico: textura procedural de tono blanco cálido con vetas suaves.
- Triglifos, régulas y mútulos en azul oscuro. Meandro rojo y azul en el geison. Artesonado azul con estrellas doradas en el techo del peristilo. Es una propuesta basada en los restos de pigmento; los colores exactos se siguen debatiendo.
- Las metopas (centauromaquia, amazonomaquia, gigantomaquia, Ilioupersis) y el friso jónico de las Panateneas son siluetas dibujadas en un canvas. A partir de ellas se calculan el mapa de color y el de normales, así que son relieves sugeridos, no esculturas detalladas.

**Interior**

- Atenea Pártenos de unos 12 m, en oro y marfil, sobre su basa y con el estanque delante.
- La iluminación del cielo se atenúa bajo el techo con un shader (`interiorShade`). Así el peristilo queda en penumbra y la naos oscura, salvo cerca de las puertas.

### Simplificaciones conocidas

- La columnata interior y las columnas del opistodomo (jónicas en el original) son columnas lisas.
- Las estatuas de los frontones son figuras de pie. En el original había figuras sentadas y recostadas, y caballos en las esquinas.
- La basa de la Atenea Pártenos es lisa: falta el relieve del nacimiento de Pandora.
- Algunas medidas interiores (la profundidad de los pórticos y del opistodomo) son aproximadas.

### Fuentes

- World History Encyclopedia: [Parthenon](https://www.worldhistory.org/parthenon/). Dimensiones generales, proporción 4:9 y curvatura del estilóbato.
- Reed College: [The Parthenon](https://www.reed.edu/glam/studyguides/temples/parthenon-intro.html). Relación entre la fachada y la anchura de la cella.
- *Architectural History* (Cambridge University Press): [Principal design methods for Greek Doric temples and their modification for the Parthenon](https://www.cambridge.org/core/journals/architectural-history/article/principal-design-methods-for-greek-doric-temples-and-their-modification-for-the-parthenon/76E28C87D6B1794DD2CDF7B90D2A405A). Método de diseño y modificaciones del Partenón.
- Wikipedia: [Parthenon](https://en.wikipedia.org/wiki/Parthenon). Medidas de la cella (29,8 × 19,2 m), frontones (28,55 × 3,45 m) y altura (13,72 m).
- Cifras clásicas de los levantamientos de F. C. Penrose (*An Investigation of the Principles of Athenian Architecture*, 1851), A. Orlandos y M. Korres, tal como aparecen en la bibliografía general. Corresponden a la columna, el entablamento, el intercolumnio, la contracción angular y la inclinación. No se consultaron directamente.
