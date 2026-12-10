from itertools import combinations_with_replacement
cases = old = new = 0
for width in [8,26]:
    masks = [0,(1<<width)-1]+[(1<<i)|(1<<j) for i,j in combinations_with_replacement(range(width),2)]
    for mask in masks:
        expected=[i for i in range(width) if mask & (1<<i)]
        result=[];bits=mask
        while bits:
            result.append((bits & -bits).bit_length()-1)
            bits &= bits-1
        assert result==expected
        cases+=1;old+=width;new+=len(result)
print(cases,old,new)
