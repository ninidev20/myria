// Datos de EJEMPLO para ver la interfaz mientras no exista el catálogo de la comunidad.
// No son mundos, mods ni obras reales: no tienen autor y no se pueden jugar ni instalar.
// Propuesta (sin decidir): el catálogo real puede empezar como archivos versionados en el repo
// (un JSON por entrada, revisado por PR) y servirse como estático, sin servidor ni registro.

export type Genero = 'construccion' | 'carreras' | 'aventura';
export type CategoriaMod = 'construccion' | 'objetos' | 'interfaz';
export type TipoObra = 'construcciones' | 'capturas';

export const GENEROS: Record<Genero, string> = {
	construccion: 'Construcción',
	carreras: 'Carreras',
	aventura: 'Aventura'
};
export const CATEGORIAS_MOD: Record<CategoriaMod, string> = {
	construccion: 'Construcción',
	objetos: 'Objetos',
	interfaz: 'Interfaz'
};
export const TIPOS_OBRA: Record<TipoObra, string> = {
	construcciones: 'Construcciones',
	capturas: 'Capturas'
};

export type MundoDelCatalogo = {
	id: string;
	nombre: string;
	descripcion: string;
	categoria: Genero;
	destacado?: boolean;
};

export type ModDelCatalogo = {
	id: string;
	nombre: string;
	descripcion: string;
	categoria: CategoriaMod;
	/** Si declara una versión de la API del SDK que esta versión de Myria entiende. */
	compatibilidad: 'compatible' | 'revision';
	api: string;
	permisos: string[];
};

export type Obra = {
	id: string;
	nombre: string;
	descripcion: string;
	categoria: TipoObra;
};

export const MUNDOS_DE_EJEMPLO: MundoDelCatalogo[] = [
	{
		id: 'islas-del-alba',
		nombre: 'Islas del Alba',
		descripcion: 'Islas flotantes con templos y cascadas para explorar sin prisa.',
		categoria: 'aventura',
		destacado: true
	},
	{
		id: 'circuito-celeste',
		nombre: 'Circuito Celeste',
		descripcion: 'Una pista de carreras que salta de isla en isla entre las nubes.',
		categoria: 'carreras'
	},
	{
		id: 'ruinas-de-cobalto',
		nombre: 'Ruinas de Cobalto',
		descripcion: 'Arcos caídos, acertijos y una puerta que nadie ha abierto.',
		categoria: 'aventura'
	},
	{
		id: 'puerto-boreal',
		nombre: 'Puerto Boreal',
		descripcion: 'Un muelle de hielo a medio hacer, listo para que lo termines.',
		categoria: 'construccion'
	},
	{
		id: 'taller-abierto',
		nombre: 'Taller Abierto',
		descripcion: 'Un terreno plano con todos los bloques a mano para construir libre.',
		categoria: 'construccion'
	},
	{
		id: 'vuelta-al-faro',
		nombre: 'Vuelta al Faro',
		descripcion: 'Carrera corta alrededor de un faro, con atajos escondidos.',
		categoria: 'carreras'
	}
];

export const MODS_DE_EJEMPLO: ModDelCatalogo[] = [
	{
		id: 'arcos-de-ceramica',
		nombre: 'Arcos de cerámica',
		descripcion: 'Añade arcos y columnas de cerámica clara para construir puertas y puentes.',
		categoria: 'construccion',
		compatibilidad: 'compatible',
		api: '0.1',
		permisos: ['Añadir bloques al mundo']
	},
	{
		id: 'bosque-redondo',
		nombre: 'Bosque redondo',
		descripcion: 'Árboles de copa redonda en tres colores, que crecen solos con el tiempo.',
		categoria: 'objetos',
		compatibilidad: 'compatible',
		api: '0.1',
		permisos: ['Añadir bloques al mundo', 'Cambiar bloques del mundo']
	},
	{
		id: 'cronometro-de-carreras',
		nombre: 'Cronómetro de carreras',
		descripcion: 'Muestra el tiempo de cada vuelta y guarda tu mejor marca en el mundo.',
		categoria: 'interfaz',
		compatibilidad: 'revision',
		api: '0.3',
		permisos: ['Mostrar indicadores en pantalla', 'Guardar datos en el mundo']
	},
	{
		id: 'bloque-saltarin',
		nombre: 'Bloque saltarín',
		descripcion: 'Un bloque que te lanza alto al pisarlo. Es el mod de ejemplo previsto para la fase 0.',
		categoria: 'objetos',
		compatibilidad: 'compatible',
		api: '0.1',
		permisos: ['Añadir bloques al mundo', 'Mover al jugador']
	}
];

export const OBRAS_DE_EJEMPLO: Obra[] = [
	{
		id: 'jardines-suspendidos',
		nombre: 'Jardines suspendidos',
		descripcion: 'Terrazas con agua que cae de una isla a otra.',
		categoria: 'construcciones'
	},
	{
		id: 'puente-de-dos-torres',
		nombre: 'Puente de dos torres',
		descripcion: 'Un puente largo entre dos torres con estandartes.',
		categoria: 'construcciones'
	},
	{
		id: 'observatorio',
		nombre: 'Observatorio',
		descripcion: 'Una cúpula con telescopio en la punta de la isla más alta.',
		categoria: 'construcciones'
	},
	{
		id: 'atardecer-en-el-muelle',
		nombre: 'Atardecer en el muelle',
		descripcion: 'Captura del muelle cuando se encienden los faroles.',
		categoria: 'capturas'
	},
	{
		id: 'niebla-de-la-manana',
		nombre: 'Niebla de la mañana',
		descripcion: 'Captura de las islas bajas entre la niebla.',
		categoria: 'capturas'
	},
	{
		id: 'salida-de-carrera',
		nombre: 'Salida de carrera',
		descripcion: 'Captura del arranque en la pista de las nubes.',
		categoria: 'capturas'
	}
];
