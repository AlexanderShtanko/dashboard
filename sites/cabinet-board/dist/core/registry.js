/** Trusted, bundled widget modules. No runtime evaluation of external code. */
import {t} from './i18n.js';
export class WidgetRegistry {
  #definitions=new Map();
  register(definition){
    if(!/^[a-z][a-z0-9-]*$/.test(definition.type)||this.#definitions.has(definition.type))throw new Error(t('Тип виджета должен быть уникальным.'));
    for(const key of ['createData','validate','renderCard'])if(typeof definition[key]!=='function')throw new Error(t('Виджету нужен {key}',{key}));
    if(!Number.isInteger(definition.version)||definition.version<1)throw new Error(t('Некорректная версия виджета'));
    this.#definitions.set(definition.type,Object.freeze({minSize:{w:220,h:170},...definition}));return this;
  }
  get(type){return this.#definitions.get(type);}
  list(){return [...this.#definitions.values()];}
  /** Returns a checked (and, if needed, migrated) copy of the node; with own=true the node itself is used. */
  normalize(node,own=false){
    const definition=this.get(node.type);
    if(!definition)return own?node:structuredClone(node); // Preserve data for modules not installed in this build.
    if(node.version>definition.version)throw new Error(t('Виджет «{title}» создан в более новой версии приложения.',{title:node.title}));
    const result=own?node:structuredClone(node);
    while(result.version<definition.version){const migrate=definition.migrations?.[result.version];if(!migrate)throw new Error(t('Нет миграции для {type} v{version}',{type:node.type,version:result.version}));result.data=migrate(result.data);result.version++;}
    if(!definition.validate(result.data))throw new Error(t('Некорректные данные виджета «{title}».',{title:node.title}));
    result.layout.w=Math.max(definition.minSize.w,result.layout.w);result.layout.h=Math.max(definition.minSize.h,result.layout.h);
    return result;
  }
}
