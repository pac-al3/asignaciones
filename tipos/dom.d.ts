/** El selector de una plantilla acaba normalmente en una etiqueta, clase, id o atributo. */
type Etiqueta<S extends string> =
  S extends `${infer K} ${string}` ? Etiqueta<K> :
  S extends `${infer K}>${string}` ? Etiqueta<K> :
  S extends `${infer K}/${string}` ? Etiqueta<K> :
  S extends `${infer K}[${string}` ? Etiqueta<K> :
  S extends `${infer K}.${string}` ? Etiqueta<K> :
  S extends `${infer K}#${string}` ? Etiqueta<K> :
  S extends `${infer K}:${string}` ? Etiqueta<K> : S;

type Elemento<K> = K extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[K] : HTMLElement;
type UltimoSegmento<S extends string> = S extends `${string} ${infer R}` ? UltimoSegmento<R> : S;

export type ElementoDeSelector<S extends string> =
  S extends `${string},${string}` ? HTMLElement : Elemento<Etiqueta<UltimoSegmento<S>>>;

export type ElementoDePlantilla<S extends string> = S extends `<${infer R}` ? Elemento<Etiqueta<R>> : HTMLElement;
