/** Trusted, bundled widget modules. No runtime evaluation of external code. */
import {t} from './i18n.js';
/** Height of a card's title bar on the board; a card without it may be this much shorter. */
export const HEADER_H=52;
export class WidgetRegistry {
  #definitions=new Map();
  register(definition){
    if(!/^[a-z][a-z0-9-]*$/.test(definition.type)||this.#definitions.has(definition.type))throw new Error(t('Тип виджета должен быть уникальным.'));
    for(const key of ['createData','validate','renderCard'])if(typeof definition[key]!=='function')throw new Error(t('Виджету нужен {key}',{key}));
    if(!Number.isInteger(definition.version)||definition.version<1)throw new Error(t('Некорректная версия виджета'));
    this.#definitions.set(definition.type,Object.freeze({minSize:{w:220,h:170},...definition}));return this;
  }
  get(type){return this.#definitions.get(type);}
  /** Whether the card shows its title bar: its own choice (node.header), else the widget's default (bare widgets start without). */
  headerShown(node){return node.header??!this.get(node.type)?.bare;}
  /** Smallest size of this card: the widget's minSize is for its default look, so a hidden or added title bar moves it. */
  minSizeOf(node){
    const def=this.get(node.type),min=def?.minSize??{w:220,h:170},shown=this.headerShown(node);
    const h=shown===!def?.bare?min.h:shown?min.h+HEADER_H:Math.max(40,min.h-HEADER_H);
    return {w:min.w,h};
  }
  list(){return [...this.#definitions.values()];}
  /** Returns a checked (and, if needed, migrated) copy of the node; with own=true the node itself is used. */
  normalize(node,own=false){
    const definition=this.get(node.type);
    if(!definition)return own?node:structuredClone(node); // Preserve data for modules not installed in this build.
    if(node.version>definition.version)throw new Error(t('Виджет «{title}» создан в более новой версии приложения.',{title:node.title}));
    const result=own?node:structuredClone(node);
    while(result.version<definition.version){const migrate=definition.migrations?.[result.version];if(!migrate)throw new Error(t('Нет миграции для {type} v{version}',{type:node.type,version:result.version}));result.data=migrate(result.data);result.version++;}
    if(!definition.validate(result.data))throw new Error(t('Некорректные данные виджета «{title}».',{title:node.title}));
    const min=this.minSizeOf(result);result.layout.w=Math.max(min.w,result.layout.w);result.layout.h=Math.max(min.h,result.layout.h);
    return result;
  }
}
