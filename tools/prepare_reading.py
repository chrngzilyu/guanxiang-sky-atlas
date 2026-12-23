"""Build local reading evidence from VizieR tables. No prose or source tables bundled."""
from pathlib import Path
import math, json, collections, urllib.request, csv, re
root=Path(__file__).resolve().parents[1]
cache=root/'local-data'
cache.mkdir(exist_ok=True)
sources={'tailhd':'III/135A/catalog&HD=5775,149805','hd':'III/135A/catalog&Ptm=%3C8.5','tailhip':'I/239/hip_main&HIP=4714,51734,72181,79634','rotmean':'III/244/mean','vel':'III/21','wds':'B/wds/wds&mag1=%3C7','jmdc':'II/345','hip':'I/239/hip_main&Vmag=%3C7.5','orbit':'I/239/hip_dm_o',
         'bsc':'V/50/catalog','notes':'V/50/notes','gc':'B/gcvs/gcvs_cat&magMax=%3C7',
         'ancient':'J/A+A/544/A31','tycho':'J/A+A/516/A28',
         'southern':'J/A+A/530/A93','hevel':'J/A+A/516/A29'}

def rows(name):
    p=cache/(name+'.tsv')
    if not p.exists():
        url='https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source='+sources[name].replace('+','%2B')+'&-out.all&-out.max=unlimited'
        raw=urllib.request.urlopen(url,timeout=120).read()
        assert b'recno\t' in raw and b'#Column' in raw and b'#INFO\tError' not in raw
        p.write_bytes(raw)
    for line in p.read_text(encoding='utf8').splitlines():
        parts=[s.strip() for s in line.split('\t')]
        if parts[0]=='recno':
            header=parts
        elif parts[0].isdigit():
            yield dict(zip(header,parts))

def sexa(s):
    a,b,c=map(float,s.lstrip('+-').split())
    return (a+b/60+c/3600)*(-1 if s.startswith('-') else 1)

def offset(star,row):
    dr=((star['raDeg']-15*sexa(row['RAJ2000'])+180)%360-180)*math.cos(math.radians(star['decDeg']))
    return 3600*math.hypot(dr, star['decDeg']-sexa(row['DEJ2000']))

def build():
    catalog=json.loads((root/'public/data/stars.json').read_text(encoding='utf8'))
    stars={s['hip']:s for s in catalog['stars'] if s.get('cn') or s.get('name') and s['hip']}
    out={n:{} for n in stars}
    historical=[('ancient','P'),('ancient','U'),('tycho','K'),('southern','F'),('southern','E'),('hevel','H')]
    for name,key in historical:
        for r in rows(name):
            if not r.get(key) or not r['HIP'] or r['I']!='1' or r.get('Flag'):continue
            if key=='P' and 'U' in r or key=='K' and 'Name' not in r:continue
            n=int(r['HIP'])
            if n not in stars:continue
            out[n].setdefault('old',{})[key]=int(r[key])
            if key=='K' and r['Delta'] and float(r['Delta'])>=0:
                out[n]['delta']=float(r['Delta'])
            if key=='E' and r['HIP1'].isdigit() and r['d1'] and int(r['HIP1']) in stars:
                out[n]['ref']=[int(r['HIP1']),r['d1']]
    for r in (*rows('hip'),*rows('tailhip')):
        n=int(r['HIP'])
        if n not in stars: continue
        if r['HD'] and stars[n].get('hd') and r['HD']!=stars[n]['hd']:continue
        d=out[n]
        if r['MultFlag']=='C' and r['Qual'] in ['A','B'] and r['rho'] and r['dHp']:
            d['pair']=[float(r['rho']),float(r['dHp']),r['n_CCDM']=='H']
        elif r['MultFlag']=='G':d['acc']=True
        if r['HvarType']=='P' and float(r['Period'] or 0)>0:d['period']=float(r['Period'])
        if r['HvarType']=='U':d['unresolved']=True
        if r['o_Hpmag'] and r['Hpmax'] and r['HPmin']:
            d['phot']=[int(r['o_Hpmag']),float(r['Hpmax']),float(r['HPmin']),r['HvarType']=='C']
    for r in rows('orbit'):
        n=int(r['HIP'])
        if n in stars and r['P']:out[n]['orbit']=round(float(r['P']),3)
    byHD=collections.defaultdict(list)
    for r in rows('bsc'):
        if r['HD']:byHD[r['HD']].append(r)
    notes=collections.defaultdict(list)
    for r in rows('notes'):
        if r['Category']=='SB:' and r['Count']=='1':notes[r['HR']].append(r['Remark'])
    for n,s in stars.items():
        rs=byHD[s.get('hd')]
        if len(rs)!=1 or not rs[0]['RAJ2000'] or offset(s,rs[0])>12:continue
        r=rs[0]
        x={}
        if 'SB' in r['n_RadVel'] and '?' not in r['n_RadVel']:
            x['sb']=r['n_RadVel']
            for note in notes[r['HR']]:
                m=re.match(r'^(\d+\.?\d*)d[, ]',note)
                if m:x['sbDays']=float(m[1])
        if r['RotVel'] and not (r['u_RotVel'] or r['l_RotVel']): x['rotation']=int(r['RotVel'])
        if r['Sep'] and float(r['Sep'])>0 and r['Dmag']:x['visual']=[float(r['Sep']),float(r['Dmag']),r['MultID']]
        if r['Multiple'] in ('D','S'):x['method']=r['Multiple']
        if x:out[n].update(x,hr=int(r['HR']))
    bins=collections.defaultdict(list)
    for n,s in stars.items():bins[math.floor(s['decDeg'])].append(n)
    for r in rows('gc'):
        if not (r['RAJ2000'] and r['DEJ2000']) or r['u_Ident'] or r['u_DEJ2000'] or ':' in r['VarType']:continue
        k=math.floor(sexa(r['DEJ2000']))
        hits=[n for j in range(k-1,k+2) for n in bins[j] if offset(stars[n],r)<4]
        if len(hits)!=1 or offset(stars[hits[0]],r)>1.5:continue
        d=out[hits[0]]
        if 'gc' in d:continue
        d['gc']=[r['GCVS'],r['VarType']]
        if r['Period'] and not (r['l_Period'] or r['u_Period'] or r['n_Period']):d['cycle']=float(r['Period'])
    for r in rows('wds'):
        if not all(r[k] for k in ['RAJ2000','DEJ2000','Obs1','Obs2','sep1','sep2','mag1','mag2']):continue
        if max(float(r['sep1']),float(r['sep2'])) >= 999.9 or max(float(r['mag1']),float(r['mag2']))>=30:continue
        if r['Obs2']<=r['Obs1'] or int(r['Nobs'])<2 or min(float(r['sep1']),float(r['sep2']))<=0:continue
        if r['Comp'] and not r['Comp'].startswith('A'):continue
        k=math.floor(sexa(r['DEJ2000']))
        hits=[n for j in range(k-1,k+2) for n in bins[j] if offset(stars[n],r)<3]
        if len(hits)!=1 or offset(stars[hits[0]],r)>1.5:continue
        d=out[hits[0]]
        if 'wds' in d and d['wds'][5]>=int(r['Nobs']): continue
        d['wds']=[r['WDS'],r['Disc'],r['Comp'],int(r['Obs1']),int(r['Obs2']),int(r['Nobs']),float(r['sep1']),float(r['sep2']),round(float(r['mag2'])-float(r['mag1']),3)]
    hdIndex=collections.defaultdict(list)
    for n,s in stars.items():
        if s.get('hd'):hdIndex[s['hd']].append(n)
    for r in rows('jmdc'):
        ids=hdIndex[r['ID1'].removeprefix('HD')]
        if len(ids)!=1 or not r['LDdiam'] or not r['BibCode'][:4].isdigit() or not r['e_LDdiam']:continue
        if not 0<float(r['e_LDdiam'])<float(r['LDdiam'])*0.2:continue
        d=out[ids[0]]
        if 'disk' not in d or d['disk'][0]<r['BibCode']:d['disk']=[r['BibCode'],float(r['LDdiam']),r['Band']]
    for r in rows('vel'):
        ids=hdIndex[r['HD']]
        if len(ids)!=1 or not r['RV'] or not r['o_RV'] or r['q_RV'] not in ('A','B','C'):continue
        if not 0<int(r['o_RV'])<999:continue
        out[ids[0]]['rv']=[int(r['GCRV']),int(r['o_RV']),float(r['RV'])]
    for r in rows('rotmean'):
        ids=hdIndex[r['catID'].removeprefix('HD ').strip()]
        if len(ids)!=1 or not r['vsini'] or r['n_vsini']:continue
        out[ids[0]]['spin']=[float(r['vsini']),int(r['o_vsini'])]
    for r in (*rows('hd'),*rows('tailhd')):
        ids=hdIndex[r['HD']]
        if len(ids)!=1 or not r['SpT'] or int(r['HD'])>225300:continue
        out[ids[0]]['cannon']=r['SpT']
    missing=[]
    for n,d in out.items():
        if not stars[n].get('cn'):continue
        if not set(d)-{'hr','phot','rotation'}:missing.append((n,stars[n]['cn']))
    print(collections.Counter(k for d in out.values() for k in d),'photometry only',len(missing))
    print(collections.Counter(d['gc'][1] for d in out.values() if 'gc' in d).most_common(40))
    assert len(out)>2600 and sum('old' in d for d in out.values())>1000
    assert not any(not d for d in out.values())
    deep={}
    for name,src in [('ngc','NGC'),('dsoadd','addendum')]:
        p=cache/(name+'.tsv')
        if not p.exists():
            p.write_bytes(urllib.request.urlopen('https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/'+src+'.csv',timeout=80).read())
        with p.open(encoding='utf8') as f:
            for r in csv.DictReader(f,delimiter=';'):
                if r['Type'] not in ('G','GCl','OCl','PN','HII','Neb','Cl+N','SNR','RfN','EmN','DrkN'):continue
                key={'TrA':'Tra','Se1':'Ser','Se2':'Ser'}.get(r['Const'],r['Const'])
                title='M '+str(int(r['M'])) if r['M'] else r['Name']
                rank=(0 if r['M'] else 15)+float(r['V-Mag'] or r['B-Mag'] or 16)
                deep.setdefault(key,[]).append((rank,[title,r['Type'],round(15*sexa(r['RA'].replace(':',' ')),4),round(sexa(r['Dec'].replace(':',' ')),4)]))
    deep={k:[r for _,r in sorted(v)[:3]] for k,v in deep.items()}
    assert len(deep)==88
    (root/'src/content/deep.json').write_text(json.dumps(deep,indent=2),encoding='utf8')
    dest=root/'public/data/observations.json'
    dest.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
if __name__=='__main__':build()
